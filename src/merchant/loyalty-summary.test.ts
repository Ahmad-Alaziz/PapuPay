import { describe, expect, it } from "vitest";
import { defaultRules, type LoyaltyRules } from "./loyalty-rules";
import { describeRuleItems } from "./loyalty-summary";

describe("terms shown to a guest and in the wizard", () => {
  const rules: LoyaltyRules = {
    ...defaultRules,
    stampsRequired: 6,
    reward: { pl: "Darmowa kawa", en: "Free coffee" },
    earnMethod: "PER_AMOUNT",
    amountPerStampMinor: 2050,
    maxPerTransaction: 2,
    maxPerDay: 4,
    expiryMonths: 3,
    requireReceipt: true,
  };
  it("explains the reward, full spending threshold and all limits in order", () => {
    const sentences = describeRuleItems(rules, "pl").map(({ text }) => text);
    expect(sentences).toEqual([
      "Zbierz 6 pieczątek → Darmowa kawa",
      expect.stringContaining("20,50 zł"),
      expect.stringContaining("2 pieczątki na transakcję"),
      expect.stringContaining("4 pieczątki dziennie"),
      expect.stringContaining("3 mies."),
      expect.stringContaining("paragon"),
      expect.stringContaining("przechodzą"),
    ]);
    const english = describeRuleItems(rules, "en");
    expect(english[0].text).toContain("Free coffee");
    expect(english[1].text).toContain("20.50 zł");
  });
  it.each(["uk", "ru", "ar"] as const)(
    "keeps the original promise in %s where a translation is missing",
    (locale) => {
      const items = describeRuleItems({ ...defaultRules, reward: rules.reward }, locale);
      expect(items[0].text).toContain("Darmowa kawa");
      expect(items.map(({ step }) => step)).toEqual(["reward", "earning", "expiry", null]);
    },
  );
});
