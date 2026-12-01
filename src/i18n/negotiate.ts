import { defaultLocale, hasLocale, type Locale } from "./config";

/** Language codes from an Accept-Language header, most preferred first ("pl-PL;q=0.9" → "pl"). */
export const preferredLanguages = (acceptLanguage: string | undefined | null) => {
  return (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return {
        lang: tag.toLowerCase().split("-")[0],
        q: q ? Number(q.trim().slice(2)) || 0 : 1,
      };
    })
    .filter((entry) => entry.lang && entry.q > 0)
    .sort((a, b) => b.q - a.q)
    .map((entry) => entry.lang);
};

/** Landing page: the saved language cookie first, then the best Accept-Language match. */
export const negotiateLocale = (
  saved: string | undefined | null,
  acceptLanguage: string | undefined | null,
): Locale => {
  if (hasLocale(saved)) return saved;
  return preferredLanguages(acceptLanguage).find(hasLocale) ?? defaultLocale;
};
