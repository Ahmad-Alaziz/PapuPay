import { describe, expect, it } from "vitest";
import {
  canonicalRules,
  defaultRules,
  limitsConflict,
  needsNewVersion,
  parseAmountMinor,
  parseCopy,
  parseCount,
  publishedWording,
  stampsForPurchase,
  type LoyaltyRules,
} from "./loyalty-rules";

const base: LoyaltyRules = {
  ...defaultRules,
  reward: { pl: "Darmowa kawa", en: "One free coffee" },
};

describe("earning stamps (examples from the business rules)", () => {
  it("gives one stamp per purchase regardless of items", () => {
    expect(stampsForPurchase({ ...base, earnMethod: "PER_PURCHASE" }, { items: 3 })).toBe(1);
  });

  it("gives one stamp per item, capped per transaction", () => {
    const rules = { ...base, earnMethod: "PER_ITEM" as const };
    expect(stampsForPurchase(rules, { items: 3 })).toBe(3);
    expect(stampsForPurchase({ ...rules, maxPerTransaction: 3 }, { items: 5 })).toBe(3);
  });

  it("counts only full spending thresholds", () => {
    const rules = { ...base, earnMethod: "PER_AMOUNT" as const, amountPerStampMinor: 2000 };
    expect(stampsForPurchase(rules, { amountMinor: 1500 })).toBe(0);
    expect(stampsForPurchase(rules, { amountMinor: 2000 })).toBe(1);
    expect(stampsForPurchase(rules, { amountMinor: 4500 })).toBe(2);
    expect(stampsForPurchase(rules, { amountMinor: 6000 })).toBe(3);
  });

  it("never gives more than one stamp per purchase, whatever limit is stored", () => {
    expect(
      stampsForPurchase({ ...base, earnMethod: "PER_PURCHASE", maxPerTransaction: 5 }, {}),
    ).toBe(1);
  });
});

describe("versioning", () => {
  it("uses only frozen reward wording, including translated and legacy fields", () => {
    const draft = { pl: { name: "Klub", reward: "Herbata" }, en: { name: "Club", reward: "Tea" } };
    expect(publishedWording(draft, base.reward)).toEqual({
      pl: { name: "Klub", reward: "Darmowa kawa" },
      en: { name: "Club", reward: "One free coffee" },
    });
    expect(publishedWording(draft, { pl: "Kawa" }).en?.reward).toBe("Kawa");
    expect(draft.pl.reward).toBe("Herbata");
  });

  it("needs a first version", () => {
    expect(needsNewVersion(base, null)).toBe(true);
  });

  it("creates a new version when the threshold changes (8 → 10 stamps)", () => {
    expect(needsNewVersion({ ...base, stampsRequired: 10 }, base)).toBe(true);
  });

  it("creates a new version when the reward wording changes", () => {
    expect(
      needsNewVersion({ ...base, reward: { ...base.reward, pl: "Darmowe ciastko" } }, base),
    ).toBe(true);
  });

  it("creates new versions for earning, limits, expiry and receipt changes", () => {
    for (const change of [
      { earnMethod: "PER_ITEM" as const },
      { maxPerDay: 5 },
      { expiryMonths: 12 },
      { requireReceipt: true },
    ]) {
      expect(needsNewVersion({ ...base, ...change }, base)).toBe(true);
    }
  });

  it("ignores fields that don't apply to the earning method", () => {
    const stored = {
      ...base,
      earnMethod: "PER_PURCHASE" as const,
      amountPerStampMinor: 2000,
      maxPerTransaction: 3,
    };
    expect(needsNewVersion(stored, base)).toBe(false);
  });

  it("ignores the order of languages", () => {
    const reordered = { ...base, reward: { en: "One free coffee", pl: "Darmowa kawa" } };
    expect(needsNewVersion(reordered, base)).toBe(false);
    expect(canonicalRules(reordered)).toEqual(canonicalRules(base));
  });
});

describe("wizard input", () => {
  it("parses amounts with comma or dot decimals", () => {
    expect(parseAmountMinor("20")).toBe(2000);
    expect(parseAmountMinor("20,50")).toBe(2050);
    expect(parseAmountMinor("20.5")).toBe(2050);
    expect(parseAmountMinor("0,50")).toBeNull();
    expect(parseAmountMinor("20.555")).toBeNull();
    expect(parseAmountMinor("-5")).toBeNull();
  });

  it("treats an empty limit as no limit and rejects out-of-range ones", () => {
    expect(parseCount("", { min: 1, max: 50 })).toEqual({ ok: true, value: null });
    expect(parseCount("3", { min: 1, max: 50 })).toEqual({ ok: true, value: 3 });
    expect(parseCount("0", { min: 1, max: 50 }).ok).toBe(false);
    expect(parseCount("2.5", { min: 1, max: 50 }).ok).toBe(false);
  });

  it("rejects a daily limit below the per-transaction limit", () => {
    expect(limitsConflict("PER_ITEM", 5, 3)).toBe(true);
    expect(limitsConflict("PER_ITEM", 3, 5)).toBe(false);
    expect(limitsConflict("PER_PURCHASE", null, 1)).toBe(false);
  });

  it("requires a name and a reward, stored as the programme's one wording", () => {
    const fields: Record<string, string> = { name: "Coffee Club", reward: "A free coffee" };
    const read = (field: string) => fields[field] ?? "";
    expect(parseCopy(read)).toEqual({
      ok: true,
      copy: { pl: { name: "Coffee Club", reward: "A free coffee" } },
    });

    fields.name = "C";
    expect(parseCopy(read)).toEqual({ ok: false, problem: { field: "name" } });

    fields.name = "Coffee Club";
    delete fields.reward;
    expect(parseCopy(read)).toEqual({ ok: false, problem: { field: "reward" } });
  });
});
