export const guestLanguages = {
  pl: "Polski",
  en: "English",
  ru: "Русский",
  uk: "Українська",
} as const;

export type Language = keyof typeof guestLanguages;

export const isGuestLanguage = (value: string | null): value is Language => {
  return value !== null && Object.hasOwn(guestLanguages, value);
};
