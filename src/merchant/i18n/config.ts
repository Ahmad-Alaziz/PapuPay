// Languages of the merchant dashboard and its emails. The landing page has its
// own, shorter list in src/i18n/config.ts; both share the NEXT_LOCALE cookie.

export const dashboardLocales = ["pl", "en", "uk", "ru", "ar"] as const;
export type DashboardLocale = (typeof dashboardLocales)[number];

/** Each language named in its own script, as people look for it in a picker. */
export const dashboardLocaleNames: Record<DashboardLocale, string> = {
  pl: "Polski",
  ar: "العربية",
  en: "English",
  uk: "Українська",
  ru: "Русский",
};

/** BCP 47 tags for Intl date and number formatting. */
export const intlLocale: Record<DashboardLocale, string> = {
  ar: "ar",
  pl: "pl-PL",
  en: "en-GB",
  uk: "uk-UA",
  ru: "ru-RU",
};

export const isDashboardLocale = (value: unknown): value is DashboardLocale => {
  return typeof value === "string" && (dashboardLocales as readonly string[]).includes(value);
};
