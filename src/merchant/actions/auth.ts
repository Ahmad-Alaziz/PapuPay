"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createRateLimiter } from "@/lib/rate-limit";
import { counterPath } from "@/merchant/counter";
import { audit } from "@/merchant/audit";
import { appOrigin } from "@/merchant/auth/origin";
import {
  forgetPendingEmail,
  pendingSignInEmail,
  rememberPendingEmail,
} from "@/merchant/auth/pending-email";
import { endSession, getCurrentUser, startSession } from "@/merchant/auth/session";
import {
  hashSignInCode,
  hashToken,
  isWellFormedCode,
  isWellFormedToken,
  minutes,
  newSignInCode,
  newToken,
  sameHash,
} from "@/merchant/auth/tokens";
import { db } from "@/merchant/db";
import { sendLoginEmail } from "@/merchant/email";
import { getDashboardLocale } from "@/merchant/i18n";
import { emailSchema } from "@/merchant/validation";
import { refreshDashboard } from "@/merchant/refresh";

const signInDestination = (formData: FormData) => {
  const next = counterPath(formData.get("next"));
  return {
    destination: next ?? "/dashboard",
    suffix: next ? `&next=${encodeURIComponent(next)}` : "",
  };
};

const linkLifetime = minutes(15);
const maxCodeAttempts = 5;
const perAddress = { limit: 3, windowMs: minutes(15) };
// Per server instance; the per-address limit below is enforced in the database.
const perClient = createRateLimiter({ limit: 10, windowMs: minutes(15) });

const clientKey = async () => {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "unknown";
};

/**
 * Emails a sign-in link and a six-digit code to anyone with dashboard access.
 * The link signs in the browser that opens it; the code is typed into the
 * browser that asked, which matters on phones, where mail apps often open
 * links in a different browser. The response is the same whether or not the
 * address has an account, so it can't be used to find out.
 */
export const requestSignInLink = async (formData: FormData) => {
  const { suffix } = signInDestination(formData);
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) redirect(`/dashboard/login?error=email${suffix}`);
  if (!perClient(await clientKey()).allowed) redirect(`/dashboard/login?error=rate${suffix}`);

  const user = await db.user.findUnique({
    where: { email: parsed.data },
    select: {
      id: true,
      locale: true,
      isPlatformAdmin: true,
      _count: { select: { memberships: true } },
    },
  });

  if (user && (user.isPlatformAdmin || user._count.memberships > 0)) {
    const recent = await db.loginToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - perAddress.windowMs) } },
    });
    if (recent < perAddress.limit) {
      // Write in the language of the page the link was requested from, and remember it.
      const locale = await getDashboardLocale();
      if (locale !== user.locale)
        await db.user.update({ where: { id: user.id }, data: { locale } });
      const { token, hash } = newToken();
      const code = newSignInCode(hash);
      await db.loginToken.create({
        data: {
          userId: user.id,
          tokenHash: hash,
          codeHash: code.hash,
          expiresAt: new Date(Date.now() + linkLifetime),
        },
      });
      let failed = false;
      try {
        await sendLoginEmail(
          parsed.data,
          locale,
          `${appOrigin()}/dashboard/login/verify?token=${token}${suffix}`,
          code.code,
        );
      } catch (error) {
        console.error("Sign-in email failed", error instanceof Error ? error.message : error);
        failed = true;
      }
      if (failed) redirect(`/dashboard/login?error=send${suffix}`);
    }
  }
  await rememberPendingEmail(parsed.data, linkLifetime / 1000);
  redirect(`/dashboard/login?sent=1${suffix}`);
};

/**
 * Signs in with the six-digit code from the email. Each code allows a few
 * wrong tries; with three emails per address every 15 minutes, guessing has
 * no realistic chance.
 */
export const verifySignInCode = async (formData: FormData) => {
  const { suffix, destination } = signInDestination(formData);
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (!isWellFormedCode(code)) redirect(`/dashboard/login?sent=1&error=code${suffix}`);
  if (!perClient(await clientKey()).allowed)
    redirect(`/dashboard/login?sent=1&error=rate${suffix}`);
  const email = await pendingSignInEmail();
  if (!email) redirect(`/dashboard/login?error=code-expired${suffix}`);

  const now = new Date();
  const live = {
    usedAt: null,
    expiresAt: { gt: now },
    codeHash: { not: null },
    attempts: { lt: maxCodeAttempts },
  };
  const tokens = await db.loginToken.findMany({
    where: { user: { email }, ...live },
    select: { id: true, userId: true, tokenHash: true, codeHash: true },
    orderBy: { createdAt: "desc" },
  });
  if (tokens.length === 0) redirect(`/dashboard/login?error=code-expired${suffix}`);
  // Count the try against every code still open for this address.
  await db.loginToken.updateMany({
    where: { id: { in: tokens.map((token) => token.id) }, ...live },
    data: { attempts: { increment: 1 } },
  });

  const match = tokens.find((token) =>
    sameHash(token.codeHash!, hashSignInCode(token.tokenHash, code)),
  );
  if (!match) redirect(`/dashboard/login?sent=1&error=code${suffix}`);
  const { count } = await db.loginToken.updateMany({
    where: { id: match.id, usedAt: null },
    data: { usedAt: now },
  });
  if (count !== 1) redirect(`/dashboard/login?error=code-expired${suffix}`);

  await forgetPendingEmail();
  await startSession(match.userId);
  await audit({
    action: "session.started",
    actorId: match.userId,
    targetType: "user",
    targetId: match.userId,
    metadata: { method: "code" },
  });
  refreshDashboard();
  redirect(destination);
};

/**
 * Uses a sign-in link. Opening the link only shows a button; signing in takes
 * this POST, so email scanners that prefetch links can't use up the token.
 */
export const completeSignIn = async (formData: FormData) => {
  const { suffix, destination } = signInDestination(formData);
  const token = formData.get("token");
  if (!isWellFormedToken(token)) redirect(`/dashboard/login?error=expired${suffix}`);
  const tokenHash = hashToken(token);

  const { count } = await db.loginToken.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (count !== 1) redirect(`/dashboard/login?error=expired${suffix}`);

  const { userId } = await db.loginToken.findUniqueOrThrow({
    where: { tokenHash },
    select: { userId: true },
  });
  await startSession(userId);
  await audit({
    action: "session.started",
    actorId: userId,
    targetType: "user",
    targetId: userId,
    metadata: { method: "link" },
  });
  refreshDashboard();
  redirect(destination);
};

export const signOut = async () => {
  const user = await getCurrentUser();
  await endSession();
  if (user)
    await audit({
      action: "session.ended",
      actorId: user.id,
      targetType: "user",
      targetId: user.id,
    });
  refreshDashboard();
  redirect("/dashboard/login");
};
