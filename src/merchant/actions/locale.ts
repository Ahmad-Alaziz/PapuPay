"use server";

import { cookies } from "next/headers";
import { localeCookie } from "@/i18n/config";
import { getCurrentUser } from "@/merchant/auth/session";
import { db } from "@/merchant/db";
import { isDashboardLocale } from "@/merchant/i18n/config";
import { refreshDashboard } from "@/merchant/refresh";

/**
 * Saves the dashboard language in the cookie shared with the landing page, and
 * on the account when signed in so emails use the same language.
 */
export const setDashboardLocale = async (formData: FormData) => {
  const locale = formData.get("locale");
  if (!isDashboardLocale(locale)) return;
  (await cookies()).set(localeCookie, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  const user = await getCurrentUser();
  if (user && user.locale !== locale)
    await db.user.update({ where: { id: user.id }, data: { locale } });
  // Redraws this page in the new language and drops pages kept in the old one.
  refreshDashboard();
};
