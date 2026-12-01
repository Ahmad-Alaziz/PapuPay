// Form rules shared by the browser and the server. The browser validates as
// people type, before anything is sent; server actions parse the same schema
// again, so a crafted request can't skip it. Messages are short codes that each
// form maps to text in the dashboard's language.
import { z } from "zod";
import {
  effectivePerTransaction,
  limits,
  parseAmountMinor,
  parseCount,
  type EarnMethod,
} from "./loyalty-rules";
import { fonts, themePresetNames, validMapLink, validReviewLink, wifiProblem } from "./venue-rules";

const text = z.string().trim();

export const brandingSchema = z.object({
  venueName: text.min(2, "name").max(80, "name"),
  address: text.max(160, "address"),
  mapUrl: text.refine((value) => !value || Boolean(validMapLink(value)), "map"),
  themePreset: z.enum(themePresetNames as [string, ...string[]], "invalid"),
  /** "theme" (or "") means the preset's own font. */
  font: z.union([z.literal(""), z.literal("theme"), z.enum(fonts)], "invalid"),
});
export type BrandingValues = z.infer<typeof brandingSchema>;

/**
 * Wi-Fi. An empty password keeps the saved one, but only when the security
 * type hasn't changed (a WEP password isn't necessarily valid for WPA).
 */
export const wifiSchema = (savedSecurity: string | null) => {
  return z
    .object({
      ssid: z.string(),
      security: z.enum(["WPA", "WEP", "NOPASS"], "invalid"),
      password: z.string(),
    })
    .superRefine((value, context) => {
      const keep =
        !value.password && value.security !== "NOPASS" && savedSecurity === value.security;
      const problem = wifiProblem(
        value.ssid,
        value.security,
        keep ? "unchanged-placeholder" : value.password,
      );
      if (problem) context.addIssue({ code: "custom", path: [problem], message: problem });
    });
};
export type WifiValues = z.infer<ReturnType<typeof wifiSchema>>;

export const reviewsSchema = z.object({
  // Required: removing the link is its own action, so an empty save is a mistake.
  reviewUrl: text.min(1, "required").refine((value) => Boolean(validReviewLink(value)), "link"),
});
export type ReviewsValues = z.infer<typeof reviewsSchema>;

const email = text.toLowerCase().max(254, "email").pipe(z.email("email"));
const language = z.enum(["pl", "en", "uk", "ru"], "invalid");

export const invitationFormSchema = z.object({
  email,
  role: z.enum(["OWNER", "MANAGER", "STAFF"], "invalid"),
  locale: language,
});
export type InvitationValues = z.infer<typeof invitationFormSchema>;

export const merchantFormSchema = z.object({
  organizationName: text.min(2, "name").max(80, "name"),
  ownerEmail: email,
  locale: language,
});
export type MerchantValues = z.infer<typeof merchantFormSchema>;

// Loyalty wizard steps.

const programText = z.object({ name: z.string(), description: z.string(), reward: z.string() });

export const rewardStepSchema = z
  .object({
    stampsRequired: z.string(),
    pl: programText,
    en: programText,
    ru: programText,
    uk: programText,
  })
  .superRefine((value, context) => {
    const stamps = parseCount(value.stampsRequired, limits.stamps);
    if (!stamps.ok || stamps.value === null) {
      context.addIssue({ code: "custom", path: ["stampsRequired"], message: "stamps" });
    }
    for (const language of ["pl", "en", "ru", "uk"] as const) {
      const entry = value[language];
      const started = Boolean(entry.name.trim() || entry.description.trim() || entry.reward.trim());
      if (language !== "pl" && !started) continue;
      const name = entry.name.trim();
      const reward = entry.reward.trim();
      if (name.length < limits.name.min || name.length > limits.name.max) {
        context.addIssue({ code: "custom", path: [language, "name"], message: "name" });
      }
      if (reward.length < limits.reward.min || reward.length > limits.reward.max) {
        context.addIssue({ code: "custom", path: [language, "reward"], message: "reward" });
      }
      if (entry.description.trim().length > limits.description.max) {
        context.addIssue({
          code: "custom",
          path: [language, "description"],
          message: "description",
        });
      }
    }
  });

export const earningStepSchema = z
  .object({
    earnMethod: z.enum(["PER_PURCHASE", "PER_ITEM", "PER_AMOUNT"], "method"),
    amountPerStamp: z.string(),
    requireReceipt: z.boolean(),
  })
  .superRefine((value, context) => {
    if (value.earnMethod === "PER_AMOUNT" && parseAmountMinor(value.amountPerStamp) === null) {
      context.addIssue({ code: "custom", path: ["amountPerStamp"], message: "amount" });
    }
  });

export const limitsStepSchema = (earnMethod: EarnMethod) => {
  return z
    .object({ maxPerTransaction: z.string(), maxPerDay: z.string() })
    .superRefine((value, context) => {
      const perTransaction =
        earnMethod === "PER_PURCHASE"
          ? { ok: true as const, value: null }
          : parseCount(value.maxPerTransaction, limits.perTransaction);
      const perDay = parseCount(value.maxPerDay, limits.perDay);
      if (!perTransaction.ok)
        context.addIssue({
          code: "custom",
          path: ["maxPerTransaction"],
          message: "perTransaction",
        });
      if (!perDay.ok) context.addIssue({ code: "custom", path: ["maxPerDay"], message: "perDay" });
      if (perTransaction.ok && perDay.ok) {
        const cap = effectivePerTransaction(earnMethod, perTransaction.value);
        if (cap !== null && perDay.value !== null && perDay.value < cap) {
          context.addIssue({ code: "custom", path: ["maxPerDay"], message: "conflict" });
        }
      }
    });
};

export const expiryStepSchema = z
  .object({ expiry: z.enum(["never", "months"]), expiryMonths: z.string() })
  .superRefine((value, context) => {
    if (value.expiry !== "months") return;
    const months = parseCount(value.expiryMonths, limits.expiryMonths);
    if (!months.ok || months.value === null) {
      context.addIssue({ code: "custom", path: ["expiryMonths"], message: "months" });
    }
  });

/** What every form action answers with: success, or which field (if any) to blame. */
export type ActionResult = { ok: true } | { ok: false; error: string; field?: string };

/** Turns the first schema issue into an action result. */
export const firstIssue = (error: z.ZodError): ActionResult => {
  const issue = error.issues[0];
  return {
    ok: false,
    error: issue?.message ?? "invalid",
    field: issue?.path.join(".") || undefined,
  };
};

export type RewardValues = z.infer<typeof rewardStepSchema>;
export type EarningValues = z.infer<typeof earningStepSchema>;
export type LimitsValues = z.infer<ReturnType<typeof limitsStepSchema>>;
export type ExpiryValues = z.infer<typeof expiryStepSchema>;
