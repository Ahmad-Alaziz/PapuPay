import { intlLocale, type DashboardLocale as Locale } from "./i18n/config";
import { loyaltySummary } from "./i18n/loyalty-summary";
import type { LoyaltyRules, WizardStep } from "./loyalty-rules";

/** "20 zł" / "20,50 zł" in Polish, "20.50 zł" in English: guests see złoty the local way. */
export const formatMoney = (minor: number, currency: string, locale: Locale) => {
  const tag = intlLocale[locale];
  const fractionDigits = minor % 100 === 0 ? 0 : 2;
  if (currency === "PLN") {
    const amount = new Intl.NumberFormat(tag, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: 2,
    }).format(minor / 100);
    return `${amount} zł`;
  }
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
  }).format(minor / 100);
};

/** The rules as short sentences, in the order a guest needs them, with the wizard step that sets each. */
export const describeRuleItems = (rules: LoyaltyRules, locale: Locale) => {
  const reward = rules.reward[locale] || rules.reward.pl || "";
  const summary = loyaltySummary[locale];
  const items: { text: string; step: WizardStep | null }[] = [
    { text: summary.goal(rules.stampsRequired, reward), step: "reward" },
  ];
  if (rules.earnMethod === "PER_PURCHASE")
    items.push({ text: summary.perPurchase, step: "earning" });
  if (rules.earnMethod === "PER_ITEM") items.push({ text: summary.perItem, step: "earning" });
  if (rules.earnMethod === "PER_AMOUNT" && rules.amountPerStampMinor) {
    const amount = formatMoney(rules.amountPerStampMinor, rules.currency, locale);
    items.push({ text: summary.perAmount(amount), step: "earning" });
  }
  if (rules.earnMethod !== "PER_PURCHASE" && rules.maxPerTransaction) {
    items.push({ text: summary.perTransaction(rules.maxPerTransaction), step: "limits" });
  }
  if (rules.maxPerDay) items.push({ text: summary.perDay(rules.maxPerDay), step: "limits" });
  items.push({
    text: rules.expiryMonths ? summary.expire(rules.expiryMonths) : summary.neverExpire,
    step: "expiry",
  });
  if (rules.requireReceipt) items.push({ text: summary.receipt, step: "earning" });
  items.push({ text: summary.carryOver, step: null });
  return items;
};
