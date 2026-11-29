import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "./audit";
import { db } from "./db";
import {
  needsNewVersion,
  rewardOf,
  type LoyaltyRules,
  type ProgramCopy,
} from "./loyalty-rules";

export const wizardSteps = ["reward", "earning", "limits", "expiry", "review"] as const;
export type WizardStep = (typeof wizardSteps)[number];

type ProgramRow = NonNullable<Awaited<ReturnType<typeof db.loyaltyProgram.findUnique>>>;
type VersionRow = Awaited<ReturnType<typeof db.loyaltyProgramVersion.findFirst>>;

export function rulesOfProgram(program: ProgramRow): LoyaltyRules {
  return {
    reward: rewardOf(program.copy as ProgramCopy),
    stampsRequired: program.stampsRequired,
    earnMethod: program.earnMethod,
    amountPerStampMinor: program.amountPerStampMinor,
    currency: program.currency,
    maxPerTransaction: program.maxPerTransaction,
    maxPerDay: program.maxPerDay,
    expiryMonths: program.expiryMonths,
    requireReceipt: program.requireReceipt,
  };
}

function rulesOfVersion(version: NonNullable<VersionRow>): LoyaltyRules {
  return {
    reward: version.reward as LoyaltyRules["reward"],
    stampsRequired: version.stampsRequired,
    earnMethod: version.earnMethod,
    amountPerStampMinor: version.amountPerStampMinor,
    currency: version.currency,
    maxPerTransaction: version.maxPerTransaction,
    maxPerDay: version.maxPerDay,
    expiryMonths: version.expiryMonths,
    requireReceipt: version.requireReceipt,
  };
}

/** The venue's programme draft, its published versions, and whether the draft differs from the latest. */
export const getLoyalty = cache(async (venueId: string) => {
  const program = await db.loyaltyProgram.findUnique({
    where: { venueId },
    include: { versions: { orderBy: { version: "desc" } } },
  });
  if (!program) return null;
  const latest = program.versions[0] ?? null;
  return {
    program,
    copy: program.copy as ProgramCopy,
    rules: rulesOfProgram(program),
    completed: new Set(program.completedSteps),
    versions: program.versions,
    rulesChanged: needsNewVersion(rulesOfProgram(program), latest ? rulesOfVersion(latest) : null),
  };
});

export type LoyaltyDraft = NonNullable<Awaited<ReturnType<typeof getLoyalty>>>;

/**
 * Freezes the draft rules into a new version if they differ from the latest
 * one, and returns the version new members should join. Call inside the
 * publish transaction (step 4), so the release and its version land together.
 */
export async function freezeLoyaltyVersion(tx: Prisma.TransactionClient, venueId: string, actorId: string) {
  const program = await tx.loyaltyProgram.findUnique({ where: { venueId } });
  if (!program) return null;
  const latest = await tx.loyaltyProgramVersion.findFirst({
    where: { programId: program.id },
    orderBy: { version: "desc" },
  });
  const rules = rulesOfProgram(program);
  if (latest && !needsNewVersion(rules, rulesOfVersion(latest))) return latest;

  const created = await tx.loyaltyProgramVersion.create({
    data: {
      programId: program.id,
      version: (latest?.version ?? 0) + 1,
      reward: rules.reward,
      stampsRequired: rules.stampsRequired,
      earnMethod: rules.earnMethod,
      amountPerStampMinor: rules.earnMethod === "PER_AMOUNT" ? rules.amountPerStampMinor : null,
      currency: rules.currency,
      maxPerTransaction: rules.earnMethod === "PER_PURCHASE" ? null : rules.maxPerTransaction,
      maxPerDay: rules.maxPerDay,
      expiryMonths: rules.expiryMonths,
      requireReceipt: rules.requireReceipt,
      createdById: actorId,
    },
  });
  await audit(
    {
      action: "loyalty.version_created",
      actorId,
      targetType: "loyalty_program_version",
      targetId: created.id,
      metadata: { venueId, version: created.version },
    },
    tx,
  );
  return created;
}
