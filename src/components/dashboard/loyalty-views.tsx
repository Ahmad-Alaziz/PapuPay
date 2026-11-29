import Link from "next/link";
import { Check } from "lucide-react";
import { intlLocale, type DashboardLocale as Locale } from "@/merchant/i18n/config";
import type { DashboardDictionary } from "@/merchant/i18n";
import { wizardSteps, type WizardStep } from "@/merchant/loyalty";
import type { LoyaltyRules, ProgramCopy } from "@/merchant/loyalty-rules";
import { themePresets, type ThemePreset } from "@/merchant/venue-rules";
import { cn } from "@/lib/utils";

type Copy = DashboardDictionary["loyalty"];

/** "20 zł" / "20,50 zł" in Polish, "20.50 zł" in English: guests see złoty the local way. */
export function formatMoney(minor: number, currency: string, locale: Locale) {
  const tag = intlLocale[locale];
  const fractionDigits = minor % 100 === 0 ? 0 : 2;
  if (currency === "PLN") {
    const amount = new Intl.NumberFormat(tag, { minimumFractionDigits: fractionDigits, maximumFractionDigits: 2 }).format(minor / 100);
    return `${amount} zł`;
  }
  return new Intl.NumberFormat(tag, { style: "currency", currency, minimumFractionDigits: fractionDigits }).format(minor / 100);
}

/** The rules as short sentences, in the order a guest needs them, with the wizard step that sets each. */
export function describeRuleItems(rules: LoyaltyRules, copy: ProgramCopy, locale: Locale, t: Copy) {
  const reward = copy[locale]?.reward ?? copy.pl.reward;
  const items: { text: string; step: WizardStep | null }[] = [
    { text: t.summary.goal(rules.stampsRequired, reward), step: "reward" },
  ];
  if (rules.earnMethod === "PER_PURCHASE") items.push({ text: t.summary.perPurchase, step: "earning" });
  if (rules.earnMethod === "PER_ITEM") items.push({ text: t.summary.perItem, step: "earning" });
  if (rules.earnMethod === "PER_AMOUNT" && rules.amountPerStampMinor) {
    const amount = formatMoney(rules.amountPerStampMinor, rules.currency, locale);
    items.push({ text: t.summary.perAmount(amount), step: "earning" });
  }
  if (rules.earnMethod !== "PER_PURCHASE" && rules.maxPerTransaction) {
    items.push({ text: t.summary.perTransaction(rules.maxPerTransaction), step: "limits" });
  }
  if (rules.maxPerDay) items.push({ text: t.summary.perDay(rules.maxPerDay), step: "limits" });
  items.push({ text: rules.expiryMonths ? t.summary.expire(rules.expiryMonths) : t.summary.neverExpire, step: "expiry" });
  if (rules.requireReceipt) items.push({ text: t.summary.receipt, step: "earning" });
  items.push({ text: t.summary.carryOver, step: null });
  return items;
}

export function describeRules(rules: LoyaltyRules, copy: ProgramCopy, locale: Locale, t: Copy) {
  return describeRuleItems(rules, copy, locale, t).map((item) => item.text);
}

/** Step indicator. Steps already saved, and the next one, are links. */
export function WizardProgress({
  current,
  completed,
  base,
  t,
}: {
  current: WizardStep;
  completed: Set<string>;
  /** The venue's loyalty page address. */
  base: string;
  t: Copy;
}) {
  return (
    <nav aria-label={t.stepOf(wizardSteps.indexOf(current) + 1, wizardSteps.length)}>
      <ol className="flex flex-wrap gap-2">
        {wizardSteps.map((step, index) => {
          const done = completed.has(step);
          const reachable = index === 0 || completed.has(wizardSteps[index - 1]) || done;
          const active = step === current;
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-6 place-items-center rounded-full text-xs font-bold",
                  active ? "bg-cream text-leaf" : done ? "bg-leaf text-cream" : "bg-leaf/10 text-leaf/60",
                )}
              >
                {done && !active ? <Check className="size-3.5" /> : index + 1}
              </span>
              {t.steps[step]}
            </>
          );
          const className = cn(
            "inline-flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 text-sm font-semibold",
            active ? "bg-leaf text-cream" : reachable ? "bg-white/70 text-leaf hover:bg-white" : "bg-white/40 text-leaf/45",
          );
          return (
            <li key={step}>
              {reachable && !active ? (
                <Link href={`${base}?step=${step}`} className={className}>
                  {content}
                </Link>
              ) : (
                <span className={className} aria-current={active ? "step" : undefined}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** What a guest sees before joining: the programme, an empty card and the rules. */
export function GuestCardPreview({
  copy,
  rules,
  locale,
  theme,
  venueName,
  t,
}: {
  copy: ProgramCopy;
  rules: LoyaltyRules;
  locale: Locale;
  theme: ThemePreset;
  venueName: string;
  t: Copy;
}) {
  const colours = themePresets[theme];
  const text = copy[locale] ?? copy.pl;
  const shown = Math.min(rules.stampsRequired, 20);
  return (
    <div
      className="rounded-[1.75rem] p-5 shadow-[0_20px_40px_-28px_rgb(23_61_43/0.5)]"
      style={{ background: colours.background, color: colours.ink, border: `1px solid ${colours.surface}` }}
    >
      <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: colours.muted }}>
        {venueName}
      </p>
      <p className="mt-1 text-xl leading-tight font-bold">{text.name}</p>
      {text.description ? (
        <p className="mt-1 text-sm" style={{ color: colours.muted }}>
          {text.description}
        </p>
      ) : null}
      <div className="mt-4 rounded-2xl p-4" style={{ background: colours.surface }}>
        <ul aria-hidden="true" className="grid grid-cols-5 gap-2">
          {Array.from({ length: shown }, (_, slot) => (
            <li
              key={slot}
              className="aspect-square rounded-full border-2 border-dashed"
              style={{ borderColor: slot === shown - 1 ? colours.accent : colours.muted, opacity: 0.6 }}
            />
          ))}
        </ul>
        <p className="mt-3 text-xs font-semibold">{t.card.stamps(0, rules.stampsRequired)}</p>
      </div>
      <ul className="mt-4 grid gap-1.5 text-sm">
        {describeRules(rules, copy, locale, t).map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" style={{ color: colours.accent }}>
              •
            </span>
            {line}
          </li>
        ))}
      </ul>
      <p className="mt-5 rounded-full px-4 py-2.5 text-center text-sm font-bold" style={{ background: colours.accent, color: "#fff" }}>
        {t.card.join}
      </p>
    </div>
  );
}
