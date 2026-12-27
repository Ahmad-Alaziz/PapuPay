import type { ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { PapayaMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { signOut } from "@/merchant/actions/auth";
import { canEditSettings } from "@/merchant/auth/organization";
import type { CurrentUser } from "@/merchant/auth/session";
import type { DashboardDictionary, DashboardLocale } from "@/merchant/i18n";
import { paths } from "@/merchant/paths";
import { DictionaryProvider } from "./dictionary-context";
import { LanguageMenu } from "./language-menu";
import type { MerchantNavLabels } from "./merchant-nav";
import { AdminNav, MemberNav } from "./member-nav";
import { AdminModeProvider, AdminStrip, CollapsibleSidebar, SidebarLabel } from "./shell-client";

export const merchantNavLabels = (t: DashboardDictionary): MerchantNavLabels => {
  return {
    nav: t.nav,
    soon: t.shell.soon,
    venue: t.venue.switchLabel,
    navLabel: t.shell.merchantNavLabel,
  };
};

export interface AppShellProps {
  user: CurrentUser;
  merchants: {
    slug: string;
    name: string;
    role: string;
    canManageTeam: boolean;
    venues: { slug: string; name: string }[];
  }[];
  locale: DashboardLocale;
  t: DashboardDictionary;
  /** The main sidebar's saved state. */
  collapsed: boolean;
  children: ReactNode;
}

/**
 * The signed-in dashboard: the admin strip, the main sidebar and the content
 * column. Rendered by the (app) layout, so it stays mounted while people move
 * between pages; only the content column changes.
 */
export const AppShell = ({ user, merchants, locale, t, collapsed, children }: AppShellProps) => {
  const roleNames = Object.fromEntries(
    Object.entries(t.roles).map(([role, copy]) => [role, copy.name]),
  );
  return (
    <DictionaryProvider locale={locale}>
      <AdminModeProvider>
        {/* --strip-height is 0 until the admin strip shows; the sidebars and preview stick below it. */}
        <div
          lang={locale}
          dir={locale === "ar" ? "rtl" : "ltr"}
          className="flex min-h-dvh flex-col [--strip-height:0px] has-data-admin-strip:[--strip-height:2.25rem]"
        >
          <a
            href="#content"
            className="sr-only z-50 rounded-full bg-leaf focus:px-5 focus:py-3 font-semibold text-cream focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
          >
            {t.shell.skip}
          </a>
          <AdminStrip />
          <div className="flex-1 lg:flex">
            <CollapsibleSidebar
              id="primary"
              initiallyCollapsed={collapsed}
              expandedWidth="lg:w-[16.5rem]"
              className="bg-card/70"
            >
              <div className="mb-4 flex items-center justify-between gap-3 lg:mt-6 lg:mb-0 lg:group-data-[collapsed=true]/sidebar:mt-0 lg:group-data-[collapsed=true]/sidebar:flex-col lg:group-data-[collapsed=true]/sidebar:gap-4">
                <Link
                  href={paths.home()}
                  aria-label="PapuPay"
                  className="inline-flex items-center gap-1.5 rounded-xl outline-none focus-visible:outline-3 focus-visible:outline-leaf"
                >
                  <PapayaMark className="size-8" />
                  <SidebarLabel className="font-heading text-[1.45rem] leading-none font-extrabold tracking-[-0.04em] text-leaf">
                    papu<span className="text-[#ff7938]">pay</span>
                  </SidebarLabel>
                </Link>
                <form action={signOut} className="ms-auto lg:hidden">
                  <button
                    type="submit"
                    className="grid size-11 place-items-center rounded-full text-leaf hover:bg-leaf/10"
                    aria-label={t.shell.signOut}
                    title={t.shell.signOut}
                  >
                    <LogOut aria-hidden className="size-5" />
                  </button>
                </form>
                <LanguageMenu
                  locale={locale}
                  label={t.shell.languageLabel}
                  pendingLabel={t.shell.changingLanguage}
                />
              </div>
              {user.isPlatformAdmin ? (
                <AdminNav label={t.shell.admin} navLabel={t.shell.navLabel} />
              ) : (
                <MemberNav
                  merchants={merchants.map((merchant) => ({
                    ...merchant,
                    canBill: merchant.role === "OWNER",
                    canEdit: canEditSettings(merchant.role as never),
                  }))}
                  labels={merchantNavLabels(t)}
                  roleNames={roleNames}
                  merchantLabel={t.shell.merchant}
                  yourMerchantsLabel={t.shell.yourMerchants}
                />
              )}
              <div className="mt-auto hidden border-t border-border pt-5 lg:block lg:group-data-[collapsed=true]/sidebar:w-full lg:group-data-[collapsed=true]/sidebar:text-center">
                <SidebarLabel className="block text-xs text-muted-foreground">
                  {t.shell.signedInAs}
                </SidebarLabel>
                <SidebarLabel className="block text-sm font-semibold">{user.email}</SidebarLabel>
                <form action={signOut} className="mt-3">
                  <button
                    type="submit"
                    title={t.shell.signOut}
                    className="inline-flex items-center gap-2 rounded-full px-1 text-sm font-semibold text-leaf/75 outline-none hover:text-leaf focus-visible:outline-3 focus-visible:outline-leaf lg:group-data-[collapsed=true]/sidebar:size-9 lg:group-data-[collapsed=true]/sidebar:justify-center lg:group-data-[collapsed=true]/sidebar:px-0 lg:group-data-[collapsed=true]/sidebar:hover:bg-leaf/[0.07]"
                  >
                    <LogOut aria-hidden="true" className="size-4 shrink-0" />
                    <SidebarLabel>{t.shell.signOut}</SidebarLabel>
                  </button>
                </form>
              </div>
            </CollapsibleSidebar>
            <div className="min-w-0 flex-1">{children}</div>
          </div>
        </div>
        <Toaster position="bottom-right" />
      </AdminModeProvider>
    </DictionaryProvider>
  );
};

/** Shown once, on the first load, while the session is read. Later navigations keep the shell. */
export const AppShellSkeleton = () => {
  return (
    <div className="min-h-dvh lg:flex" aria-busy="true">
      <div className="hidden w-[16.5rem] gap-3 border-r border-border bg-card/70 px-5 py-7 lg:grid lg:content-start">
        <Skeleton className="h-9 w-36 rounded-xl" />
        <Skeleton className="mt-6 h-10 rounded-2xl" />
        <Skeleton className="h-10 rounded-2xl" />
        <Skeleton className="h-10 rounded-2xl" />
      </div>
      <div className="flex-1">
        <ContentSkeleton />
      </div>
    </div>
  );
};

export interface ContentAreaProps {
  children: ReactNode;
  wide?: boolean;
}

/** The content column: one main landmark, a readable width, and a short fade-in. */
export const ContentArea = ({ children, wide = false }: ContentAreaProps) => {
  return (
    <main
      id="content"
      tabIndex={-1}
      className="px-4 py-8 outline-none max-lg:has-[[data-scanner]]:py-4 sm:px-8 lg:px-12 lg:py-12"
    >
      <div
        className={`mx-auto animate-in duration-300 fade-in ${wide ? "max-w-6xl" : "max-w-4xl"}`}
      >
        {children}
      </div>
    </main>
  );
};

export interface ContentSkeletonProps {
  wide?: boolean;
}

/** Placeholder for the content column while a page loads. */
export const ContentSkeleton = ({ wide = false }: ContentSkeletonProps) => {
  return (
    <div className="px-4 py-8 sm:px-8 lg:px-12 lg:py-12" aria-busy="true">
      <div className={`mx-auto grid gap-4 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
        <Skeleton className="h-4 w-32 rounded-full" />
        <Skeleton className="h-11 w-2/3 rounded-2xl" />
        <Skeleton className="h-5 w-1/2 rounded-full" />
        <Skeleton className="mt-6 h-48 rounded-[2rem]" />
        <Skeleton className="h-32 rounded-[2rem]" />
      </div>
    </div>
  );
};
