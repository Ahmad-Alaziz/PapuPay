"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DashboardLocale } from "@/merchant/i18n/config";
import { dictionaries, type DashboardDictionary } from "@/merchant/i18n/dictionaries";

const DictionaryContext = createContext<{ locale: DashboardLocale; t: DashboardDictionary }>({
  locale: "pl",
  t: dictionaries.pl,
});

/** Gives client components the dashboard's text in the current language. */
export function DictionaryProvider({
  locale,
  children,
}: {
  locale: DashboardLocale;
  children: ReactNode;
}) {
  return (
    <DictionaryContext value={{ locale, t: dictionaries[locale] }}>{children}</DictionaryContext>
  );
}

export function useDictionary() {
  return useContext(DictionaryContext);
}
