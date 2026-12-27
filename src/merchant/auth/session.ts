import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { counterPath } from "@/merchant/counter";
import { db } from "@/merchant/db";
import { days, hashToken, isWellFormedToken, newToken } from "./tokens";

const production = process.env.NODE_ENV === "production";
// __Host- cookies must be Secure, path=/ and host-only, so a subdomain can't set or read them.
const sessionCookie = production ? "__Host-papupay_session" : "papupay_session";
// A session ends after 30 days without use. Each day it's used pushes that
// forward, so a counter phone that's opened every shift stays signed in, up to
// a year after signing in. The cookie itself lasts the full year; the database
// decides whether it still counts.
const idleLifetime = days(30);
const maxLifetime = days(365);
const renewEvery = days(1);

export const startSession = async (userId: string) => {
  const { token, hash } = newToken();
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const now = Date.now();
  await db.session.create({
    data: { userId, tokenHash: hash, expiresAt: new Date(now + idleLifetime), userAgent },
  });
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    expires: new Date(now + maxLifetime),
  });
};

export const endSession = async () => {
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  if (isWellFormedToken(token))
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  store.delete({
    name: sessionCookie,
    path: "/",
    secure: production,
    httpOnly: true,
    sameSite: "lax",
  });
};

/**
 * The signed-in user with their organisations, or null. Reads the request's
 * cookies, so call it inside a Suspense boundary or a server action.
 */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!isWellFormedToken(token)) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      expiresAt: true,
      createdAt: true,
      renewedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          locale: true,
          isPlatformAdmin: true,
          memberships: {
            select: {
              role: true,
              venueId: true,
              organization: { select: { id: true, name: true, slug: true } },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });
  const now = Date.now();
  if (
    !session ||
    session.expiresAt.getTime() <= now ||
    session.createdAt.getTime() + maxLifetime <= now
  )
    return null;
  if (now - session.renewedAt.getTime() >= renewEvery) {
    // After the response, so the page doesn't wait for it.
    after(() =>
      db.session
        .update({
          where: { id: session.id },
          data: { renewedAt: new Date(now), expiresAt: new Date(now + idleLifetime) },
        })
        .catch(() => {}),
    );
  }
  return session.user;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export const requireUser = async (): Promise<CurrentUser> => {
  const user = await getCurrentUser();
  if (!user) {
    const next = counterPath((await headers()).get("x-papupay-counter"));
    redirect(next ? `/dashboard/login?next=${encodeURIComponent(next)}` : "/dashboard/login");
  }
  return user;
};
