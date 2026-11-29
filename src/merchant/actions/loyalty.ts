"use server";

import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/merchant/audit";
import { db } from "@/merchant/db";
import { wizardSteps, type WizardStep } from "@/merchant/loyalty";
import {
  defaultRules,
  earnMethods,
  limits,
  limitsConflict,
  parseAmountMinor,
  parseCopy,
  parseCount,
  type EarnMethod,
} from "@/merchant/loyalty-rules";
import { paths } from "@/merchant/paths";
import { requireVenueById } from "@/merchant/venues";

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

/** Saves one wizard step of the venue's loyalty programme draft, then moves to the next step. */
export async function saveLoyaltyStep(formData: FormData) {
  const access = await requireVenueById(formData.get("venueId"));
  if (!access) redirect("/dashboard");
  const { context, venue } = access;
  const step = text(formData, "step") as WizardStep;
  if (!wizardSteps.includes(step)) redirect("/dashboard");

  const page = paths.venue(context.organization.slug, venue.slug, "loyalty");
  function fail(error: string): never {
    redirect(`${page}?step=${step}&error=${error}`);
  }
  const program = await db.loyaltyProgram.findUnique({
    where: { venueId: venue.id },
    select: { id: true, earnMethod: true, maxPerTransaction: true, completedSteps: true },
  });
  if (!program && step !== "reward") fail("order");

  let data: Prisma.LoyaltyProgramUncheckedUpdateInput = {};

  if (step === "reward") {
    const copy = parseCopy((language, field) => text(formData, `${language}.${field}`));
    if (!copy.ok) fail(copy.problem.field);
    const stamps = parseCount(text(formData, "stampsRequired"), limits.stamps);
    if (!stamps.ok || stamps.value === null) fail("stamps");
    data = { copy: copy.copy, stampsRequired: stamps.value };
  }

  if (step === "earning") {
    const method = text(formData, "earnMethod") as EarnMethod;
    if (!earnMethods.includes(method)) fail("method");
    const amount = method === "PER_AMOUNT" ? parseAmountMinor(text(formData, "amountPerStamp")) : null;
    if (method === "PER_AMOUNT" && amount === null) fail("amount");
    data = { earnMethod: method, amountPerStampMinor: amount, requireReceipt: formData.get("requireReceipt") === "on" };
  }

  if (step === "limits") {
    const perTransaction =
      program!.earnMethod === "PER_PURCHASE"
        ? { ok: true as const, value: null }
        : parseCount(text(formData, "maxPerTransaction"), limits.perTransaction);
    if (!perTransaction.ok) fail("perTransaction");
    const perDay = parseCount(text(formData, "maxPerDay"), limits.perDay);
    if (!perDay.ok) fail("perDay");
    if (limitsConflict(program!.earnMethod, perTransaction.value, perDay.value)) fail("conflict");
    data = { maxPerTransaction: perTransaction.value, maxPerDay: perDay.value };
  }

  if (step === "expiry") {
    const expires = text(formData, "expiry") === "months";
    const months = parseCount(text(formData, "expiryMonths"), limits.expiryMonths);
    if (expires && (!months.ok || months.value === null)) fail("months");
    data = { expiryMonths: expires && months.ok ? months.value : null };
  }

  const completed = Array.from(new Set([...(program?.completedSteps ?? []), step]));
  await db.$transaction(async (tx) => {
    const saved = program
      ? await tx.loyaltyProgram.update({
          where: { id: program.id },
          data: { ...data, completedSteps: completed, updatedById: context.user.id },
        })
      : await tx.loyaltyProgram.create({
          data: {
            ...defaultRules,
            ...(data as { copy: Prisma.InputJsonValue; stampsRequired: number }),
            venueId: venue.id,
            completedSteps: completed,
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
  });

  const next = wizardSteps[wizardSteps.indexOf(step) + 1];
  redirect(next ? `${page}?step=${next}` : `${page}?notice=saved`);
}
