export const guestLanguages = {
  pl: "Polski",
  ar: "العربية",
  en: "English",
  ru: "Русский",
  uk: "Українська",
} as const;

export type Language = keyof typeof guestLanguages;

export const isGuestLanguage = (value: string | null): value is Language => {
  return value !== null && Object.hasOwn(guestLanguages, value);
};

export const initialLanguage = (): Language => {
  const requested = new URLSearchParams(location.search).get("lang");
  if (isGuestLanguage(requested)) return requested;
  try {
    const saved = localStorage.getItem("papupay-language");
    if (isGuestLanguage(saved)) return saved;
  } catch {
    /* Optional storage. */
  }
  return (
    (navigator.languages ?? [navigator.language])
      .map((tag) => tag.split("-")[0].toLowerCase())
      .find(isGuestLanguage) ?? "pl"
  );
};
