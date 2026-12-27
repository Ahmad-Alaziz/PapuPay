import type { DashboardLocale as Locale } from "@/merchant/i18n/config";
import type { DashboardDictionary } from "@/merchant/i18n";
import { describeRuleItems } from "@/merchant/loyalty-summary";
export { formatMoney } from "@/merchant/loyalty-summary";
import type { LoyaltyRules, ProgramCopy } from "@/merchant/loyalty-rules";
import { themePresets, type ThemePreset } from "@/merchant/venue-rules";

type Copy = DashboardDictionary["loyalty"];

export interface GuestCardPreviewProps {
  copy: ProgramCopy;
  rules: LoyaltyRules;
  locale: Locale;
  theme: ThemePreset;
  venueName: string;
  t: Copy;
}

/** What a guest sees before joining: the programme, an empty card and the rules. */
export const GuestCardPreview = ({
  copy,
  rules,
  locale,
  theme,
  venueName,
  t,
}: GuestCardPreviewProps) => {
  const colours = themePresets[theme];
  const text = copy.pl;
  const shown = Math.min(rules.stampsRequired, 20);
  return (
    <div
      className="rounded-[1.75rem] p-5 shadow-[0_20px_40px_-28px_rgb(23_61_43/0.5)]"
      style={{
        background: colours.background,
        color: colours.ink,
        border: `1px solid ${colours.surface}`,
      }}
    >
      <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: colours.muted }}>
        {venueName}
      </p>
      <p className="mt-1 text-xl leading-tight font-bold">{text.name}</p>
      <div className="mt-4 rounded-2xl p-4" style={{ background: colours.surface }}>
        <ul aria-hidden="true" className="grid grid-cols-5 gap-2">
          {Array.from({ length: shown }, (_, slot) => (
            <li
              key={slot}
              className="aspect-square rounded-full border-2 border-dashed"
              style={{
                borderColor: slot === shown - 1 ? colours.accent : colours.muted,
                opacity: 0.6,
              }}
            />
          ))}
        </ul>
        <p className="mt-3 text-xs font-semibold">{t.card.stamps(0, rules.stampsRequired)}</p>
      </div>
      <ul className="mt-4 grid gap-1.5 text-sm">
        {describeRuleItems(rules, locale).map(({ text: line }) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" style={{ color: colours.accent }}>
              •
            </span>
            {line}
          </li>
        ))}
      </ul>
      <p
        className="mt-5 rounded-full px-4 py-2.5 text-center text-sm font-bold"
        style={{ background: colours.accent, color: "#fff" }}
      >
        {t.card.join}
      </p>
    </div>
  );
};
