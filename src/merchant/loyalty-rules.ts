// Loyalty programme rules from "PapuPay — MVP Loyalty Programme Configuration
// and Business Rules": validation for the setup wizard, and the comparison that
// decides when published rules need a new version. No database access here.

export const wizardSteps = ["reward", "earning", "limits", "expiry", "review"] as const;
export type WizardStep = (typeof wizardSteps)[number];

export const earnMethods = ["PER_PURCHASE", "PER_ITEM", "PER_AMOUNT"] as const;
export type EarnMethod = (typeof earnMethods)[number];

export const programLanguages = ["pl", "en", "ru", "uk", "ar"] as const;
export type ProgramLanguage = (typeof programLanguages)[number];

// Stored as JSON (Prisma's InputJsonValue): a `type` alias keeps the implicit index
// signature JSON values need, which an interface doesn't have.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ProgramText = {
  name: string;
  reward: string;
  /** No longer asked for; older programmes may still have one. */
  description?: string;
};
/**
 * The programme's wording. There is one, in whatever words the merchant chose,
 * stored under `pl`: the key every reader has always fallen back to. Older
 * programmes may also carry other languages; nothing reads them any more.
 */
export type ProgramCopy = { pl: ProgramText } & Partial<
  Record<Exclude<ProgramLanguage, "pl">, ProgramText>
>;

/** The programme's name and reward, as guests see them. */
export const programWording = (copy: ProgramCopy): ProgramText => copy.pl;

/** The contractual part: what a customer was promised when they joined. */
export interface LoyaltyRules {
  reward: Partial<Record<ProgramLanguage, string>>;
  stampsRequired: number;
  earnMethod: EarnMethod;
  amountPerStampMinor: number | null;
  currency: string;
  maxPerTransaction: number | null;
  maxPerDay: number | null;
  expiryMonths: number | null;
  requireReceipt: boolean;
}

/** The immutable terms used by both the guest and the Counter. */
export interface PublishedLoyaltyRules extends LoyaltyRules {
  version: number;
}

/** A programme name may be edited independently. Its reward may only come from a version. */
export const publishedWording = (copy: ProgramCopy, reward: LoyaltyRules["reward"]) => {
  const text: Partial<Record<ProgramLanguage, ProgramText>> = {};
  for (const language of programLanguages) {
    const wording = copy[language];
    const promised = reward[language] || reward.pl;
    if (wording && promised) text[language] = { ...wording, reward: promised };
  }
  return text;
};

export const limits = {
  stamps: { min: 2, max: 50 },
  perTransaction: { min: 1, max: 50 },
  perDay: { min: 1, max: 100 },
  expiryMonths: { min: 1, max: 60 },
  // 1.00 to 10,000.00 in the currency, stored in minor units.
  amountMinor: { min: 100, max: 1_000_000 },
  name: { min: 2, max: 60 },
  reward: { min: 2, max: 80 },
} as const;

/** Defaults the document recommends for a new programme. */
export const defaultRules = {
  stampsRequired: 8,
  earnMethod: "PER_PURCHASE",
  amountPerStampMinor: null,
  currency: "PLN",
  maxPerTransaction: null,
  maxPerDay: null,
  expiryMonths: null,
  requireReceipt: false,
} as const satisfies Omit<LoyaltyRules, "reward">;

const hasControlCharacters = (value: string) => /[\u0000-\u001f\u007f]/.test(value);

export interface CountRange {
  min: number;
  max: number;
}

/** Whole numbers only, within a range. Empty means "no value". */
export const parseCount = (raw: unknown, range: CountRange) => {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: true as const, value: null };
  if (!/^\d{1,6}$/.test(value)) return { ok: false as const };
  const number = Number(value);
  return number >= range.min && number <= range.max
    ? { ok: true as const, value: number }
    : { ok: false as const };
};

/** Parses "20", "20,50" or "20.5" into minor units (2000, 2050, 2050). */
export const parseAmountMinor = (raw: unknown) => {
  const value = typeof raw === "string" ? raw.trim().replace(/\s/g, "") : "";
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return minor >= limits.amountMinor.min && minor <= limits.amountMinor.max ? minor : null;
};

export interface TextProblem {
  field: "name" | "reward";
}

/** The programme's name and reward: both required. */
export const parseCopy = (read: (field: "name" | "reward") => string) => {
  const text = { name: read("name").trim(), reward: read("reward").trim() };
  for (const field of ["name", "reward"] as const) {
    const bounds = limits[field];
    if (
      text[field].length < bounds.min ||
      text[field].length > bounds.max ||
      hasControlCharacters(text[field])
    ) {
      return { ok: false as const, problem: { field } satisfies TextProblem };
    }
  }
  return { ok: true as const, copy: { pl: text } satisfies ProgramCopy };
};

/**
 * The per-transaction limit for the earning method. One stamp per purchase
 * always gives exactly one stamp, so its limit is fixed at 1.
 */
export const effectivePerTransaction = (
  earnMethod: EarnMethod,
  maxPerTransaction: number | null,
) => {
  return earnMethod === "PER_PURCHASE" ? 1 : maxPerTransaction;
};

/** A daily limit below the per-transaction limit would make the latter meaningless. */
export const limitsConflict = (
  earnMethod: EarnMethod,
  maxPerTransaction: number | null,
  maxPerDay: number | null,
) => {
  const perTransaction = effectivePerTransaction(earnMethod, maxPerTransaction);
  return perTransaction !== null && maxPerDay !== null && maxPerDay < perTransaction;
};

export const rewardOf = (copy: ProgramCopy): LoyaltyRules["reward"] => {
  return { pl: programWording(copy).reward };
};

/** Normalises rules so equal promises compare equal (key order, irrelevant fields). */
export const canonicalRules = (rules: LoyaltyRules): LoyaltyRules => {
  return {
    // The one reward text (older versions also held translations, which no longer count).
    reward: { pl: rules.reward.pl },
    stampsRequired: rules.stampsRequired,
    earnMethod: rules.earnMethod,
    amountPerStampMinor: rules.earnMethod === "PER_AMOUNT" ? rules.amountPerStampMinor : null,
    currency: rules.currency,
    maxPerTransaction: rules.earnMethod === "PER_PURCHASE" ? null : rules.maxPerTransaction,
    maxPerDay: rules.maxPerDay,
    expiryMonths: rules.expiryMonths,
    requireReceipt: rules.requireReceipt,
  };
};

/**
 * Whether publishing these rules needs a new version. Any change to the reward,
 * threshold, earning, limits, expiry or receipt rule does; wording such as the
 * programme name does not.
 */
export const needsNewVersion = (draft: LoyaltyRules, latest: LoyaltyRules | null) => {
  if (!latest) return true;
  return JSON.stringify(canonicalRules(draft)) !== JSON.stringify(canonicalRules(latest));
};

export interface Purchase {
  items?: number;
  amountMinor?: number;
}

/** Stamps earned from one purchase under the rules, before the daily limit. */
export const stampsForPurchase = (
  rules: Pick<LoyaltyRules, "earnMethod" | "amountPerStampMinor" | "maxPerTransaction">,
  purchase: Purchase,
) => {
  const raw =
    rules.earnMethod === "PER_PURCHASE"
      ? 1
      : rules.earnMethod === "PER_ITEM"
        ? Math.max(0, Math.floor(purchase.items ?? 0))
        : rules.amountPerStampMinor
          ? Math.floor(Math.max(0, purchase.amountMinor ?? 0) / rules.amountPerStampMinor)
          : 0;
  const cap = effectivePerTransaction(rules.earnMethod, rules.maxPerTransaction);
  return cap === null ? raw : Math.min(raw, cap);
};
