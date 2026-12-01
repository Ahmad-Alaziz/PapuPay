"use server";

import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/merchant/audit";
import { db } from "@/merchant/db";
import {
  earningStepSchema,
  expiryStepSchema,
  firstIssue,
  limitsStepSchema,
  rewardStepSchema,
  type ActionResult,
} from "@/merchant/forms";
import {
  defaultRules,
  limits,
  parseAmountMinor,
  parseCopy,
  parseCount,
  wizardSteps,
  type ProgramLanguage,
  type ProgramText,
  type WizardStep,
} from "@/merchant/loyalty-rules";
import { freezeLoyaltyVersion } from "@/merchant/loyalty";
import { requireVenueById } from "@/merchant/venues";
import { refreshDashboard } from "@/merchant/refresh";

/**
 * Saves one step of a venue's loyalty draft. The wizard moves on as soon as a
 * step passes the browser's checks and saves in the background; the same
 * schemas run here, and a failure sends the wizard back to that step.
 */
export const saveLoyaltyStep = async (
  venueId: string,
  step: WizardStep,
  values: unknown,
): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return { ok: false, error: "forbidden" };
  if (!wizardSteps.includes(step)) return { ok: false, error: "invalid" };
  const { context, venue } = access;

  const program = await db.loyaltyProgram.findUnique({
    where: { venueId: venue.id },
    select: { id: true, earnMethod: true, completedSteps: true },
  });
  if (!program && step !== "reward") return { ok: false, error: "order" };
  // Going live needs every rule set first.
  if (
    step === "review" &&
    !wizardSteps.filter((s) => s !== "review").every((s) => program!.completedSteps.includes(s))
  ) {
    return { ok: false, error: "order" };
  }

  let data: Prisma.LoyaltyProgramUncheckedUpdateInput = {};

  if (step === "reward") {
    const parsed = rewardStepSchema.safeParse(values);
    if (!parsed.success) return firstIssue(parsed.error);
    const texts = parsed.data as unknown as Record<ProgramLanguage, ProgramText>;
    const copy = parseCopy((language, field) => texts[language]?.[field] ?? "");
    if (!copy.ok)
      return {
        ok: false,
        error: copy.problem.field,
        field: `${copy.problem.language}.${copy.problem.field}`,
      };
    const stamps = parseCount(parsed.data.stampsRequired, limits.stamps);
    if (!stamps.ok || stamps.value === null)
      return { ok: false, error: "stamps", field: "stampsRequired" };
    data = { copy: copy.copy, stampsRequired: stamps.value };
  }

  if (step === "earning") {
    const parsed = earningStepSchema.safeParse(values);
    if (!parsed.success) return firstIssue(parsed.error);
    const { earnMethod, amountPerStamp, requireReceipt } = parsed.data;
    data = {
      earnMethod,
      amountPerStampMinor: earnMethod === "PER_AMOUNT" ? parseAmountMinor(amountPerStamp) : null,
      requireReceipt,
    };
  }

  if (step === "limits") {
    const parsed = limitsStepSchema(program!.earnMethod).safeParse(values);
    if (!parsed.success) return firstIssue(parsed.error);
    const perTransaction = parseCount(parsed.data.maxPerTransaction, limits.perTransaction);
    const perDay = parseCount(parsed.data.maxPerDay, limits.perDay);
    data = {
      maxPerTransaction:
        program!.earnMethod === "PER_PURCHASE" || !perTransaction.ok ? null : perTransaction.value,
      maxPerDay: perDay.ok ? perDay.value : null,
    };
  }

  if (step === "expiry") {
    const parsed = expiryStepSchema.safeParse(values);
    if (!parsed.success) return firstIssue(parsed.error);
    const months = parseCount(parsed.data.expiryMonths, limits.expiryMonths);
    data = { expiryMonths: parsed.data.expiry === "months" && months.ok ? months.value : null };
  }

  await db.$transaction(async (tx) => {
    // Append rather than overwrite, so concurrent saves can't drop each other's step.
    const saved = program
      ? await tx.loyaltyProgram.update({
          where: { id: program.id },
          data: {
            ...data,
            ...(program.completedSteps.includes(step) ? {} : { completedSteps: { push: step } }),
            updatedById: context.user.id,
          },
        })
      : await tx.loyaltyProgram.create({
          data: {
            ...defaultRules,
            ...(data as { copy: Prisma.InputJsonValue; stampsRequired: number }),
            venueId: venue.id,
            completedSteps: [step],
            updatedById: context.user.id,
          },
        });
    await audit(
      {
        action: "loyalty.draft_updated",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "loyalty_program",
        targetId: saved.id,
        metadata: { step, fields: Object.keys(data) },
      },
      tx,
    );
    // Done: the rules go live for guests. A new version only when they changed,
    // so existing members keep the rules they joined under.
    if (step === "review") await freezeLoyaltyVersion(tx, venue.id, context.user.id);
  });
  refreshDashboard();
  return { ok: true };
};
