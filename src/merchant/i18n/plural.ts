interface PluralForms extends Partial<Record<Intl.LDMLPluralRule, string>> {
  /** The fallback form, used for any category the language doesn't list. */
  many: string;
}

/**
 * A count with its noun in the language's plural form ("1 pieczątka", "3 pieczątki",
 * "5 pieczątek"), using the CLDR rules built into Intl.PluralRules.
 */
export const pluralCount = (locale: string, forms: PluralForms) => {
  const rules = new Intl.PluralRules(locale);
  return (count: number) => `${count} ${forms[rules.select(count)] ?? forms.many}`;
};
