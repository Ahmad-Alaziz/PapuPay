import type { Language } from "@/guest/catalog";
import type { MenuItem } from "@/guest-api/types";

// Prices are stored as hundredths. Only offer currencies with two minor digits.
export const menuCurrencies = ["PLN", "EUR", "USD", "GBP", "CZK", "UAH", "AED", "SAR"] as const;
export const maxMenuPriceMinor = 99_999_999;

/** Blank means unpriced. Reject fractional cents rather than rounding a guest's price. */
export const parseMenuPrice = (input: string) => {
  const text = input.trim().replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
  if (!text) return null;
  const parts = /^(\d{1,6})(?:[.,٫](\d{1,2}))?$/.exec(text);
  if (!parts) return undefined;
  return Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"));
};

export const formatMenuPrice = (
  { priceMinor, currency = "PLN" }: Pick<MenuItem, "priceMinor" | "currency">,
  language: Language,
) =>
  priceMinor == null
    ? ""
    : new Intl.NumberFormat(language, { style: "currency", currency }).format(priceMinor / 100);

/** Pick the guest-visible fields explicitly, both for the draft preview and public API. */
export const publicMenuItem = (
  item: Omit<MenuItem, "photoUrl"> & { photo: { url: string } | null },
): MenuItem => ({
  id: item.id,
  name: item.name,
  summary: item.summary,
  description: item.description,
  translations: item.translations,
  category: item.category,
  priceMinor: item.priceMinor,
  currency: item.currency,
  soldOut: item.soldOut,
  kcal: item.kcal,
  allergens: item.allergens,
  photoUrl: item.photo?.url ?? null,
});

/** A translation changes the heading, never the grouping or the merchant's order. */
export const menuSections = (items: MenuItem[], language: Language) => {
  const sections = new Map<string, MenuItem[]>();
  for (const item of items) {
    const category = item.category?.trim() || "";
    const section = sections.get(category);
    if (section) section.push(item);
    else sections.set(category, [item]);
  }
  const other = { pl: "Inne", en: "Other", uk: "Інше", ru: "Другое", ar: "أخرى" };
  return Array.from(sections, ([category, dishes]) => {
    const translated =
      language === "pl"
        ? ""
        : dishes.map((dish) => dish.translations?.[language]?.category?.trim()).find(Boolean);
    return {
      category,
      heading: category ? translated || category : sections.size > 1 ? other[language] : "",
      dishes,
    };
  });
};
