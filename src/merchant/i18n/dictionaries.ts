import { ar } from "./ar";
// All dashboard dictionaries, safe to import from client components (no
// request access here). Client forms need them because some messages are
// functions (plurals, names), which can't be passed from server to client.
import type { DashboardLocale } from "./config";
import { en, type DashboardDictionary } from "./en";
import { pl } from "./pl";
import { ru } from "./ru";
import { uk } from "./uk";

export const dictionaries: Record<DashboardLocale, DashboardDictionary> = { pl, en, uk, ru, ar };
export type { DashboardDictionary };
