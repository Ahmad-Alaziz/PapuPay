"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DashboardLocale } from "@/merchant/i18n/config";
import { dictionaries, type DashboardDictionary } from "@/merchant/i18n/dictionaries";

const DictionaryContext = createContext<{ locale: DashboardLocale; t: DashboardDictionary }>({
  locale: "pl",
  t: dictionaries.pl,
});

export interface DictionaryProviderProps {
  locale: DashboardLocale;
  children: ReactNode;
}

/** Gives client components the dashboard's text in the current language. */
export const DictionaryProvider = ({ locale, children }: DictionaryProviderProps) => {
  return (
    <DictionaryContext value={{ locale, t: dictionaries[locale] }}>{children}</DictionaryContext>
  );
};

export const useDictionary = () => {
  return useContext(DictionaryContext);
};
