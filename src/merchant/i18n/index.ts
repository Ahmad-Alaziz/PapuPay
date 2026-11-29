import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { localeCookie } from "@/i18n/config";
import { preferredLanguages } from "@/i18n/negotiate";
import { isDashboardLocale, type DashboardLocale } from "./config";
import { en, type DashboardDictionary } from "./en";
import { pl } from "./pl";
import { ru } from "./ru";
import { uk } from "./uk";

const dictionaries: Record<DashboardLocale, DashboardDictionary> = { pl, en, uk, ru };

export function dictionaryFor(locale: DashboardLocale) {
  return dictionaries[locale];
}

/**
 * The saved language (cookie shared with the landing page), then the browser's
 * languages, then Polish. Reads request data, so call it inside a Suspense boundary.
 */
export const getDashboardLocale = cache(async (): Promise<DashboardLocale> => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const saved = cookieStore.get(localeCookie)?.value;
  if (isDashboardLocale(saved)) return saved;
  return preferredLanguages(headerList.get("accept-language")).find(isDashboardLocale) ?? "pl";
});

export async function getDashboardDictionary() {
  const locale = await getDashboardLocale();
  return { locale, t: dictionaries[locale] };
}

export type { DashboardDictionary, DashboardLocale };
