import type { ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { signOut } from "@/merchant/actions/auth";
import type { CurrentUser } from "@/merchant/auth/session";
import { canEditSettings } from "@/merchant/auth/organization";
import type { DashboardDictionary, DashboardLocale } from "@/merchant/i18n";
import { paths } from "@/merchant/paths";
import { LanguageMenu } from "./language-menu";
import type { MerchantNavLabels } from "./merchant-nav";
import { AdminNav, MemberNav } from "./member-nav";

export function merchantNavLabels(t: DashboardDictionary): MerchantNavLabels {
  return { nav: t.nav, soon: t.shell.soon, venue: t.venue.switchLabel, navLabel: t.shell.merchantNavLabel };
}

/**
 * The signed-in dashboard: the main sidebar and the content column. Rendered by
 * the (app) layout, so it stays mounted while people move between pages; only
 * the content column changes.
 */
export function AppShell({
  user,
  merchants,
  locale,
  t,
  children,
}: {
  user: CurrentUser;
  merchants: { slug: string; name: string; role: string; venues: { slug: string; name: string }[] }[];
  locale: DashboardLocale;
  t: DashboardDictionary;
  children: ReactNode;
}) {
  const roleNames = Object.fromEntries(Object.entries(t.roles).map(([role, copy]) => [role, copy.name]));
  return (
    <div lang={locale} className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_1fr]">
      <a
        href="#content"
        className="sr-only z-50 rounded-full bg-leaf px-5 py-3 font-semibold text-cream focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        {t.shell.skip}
      </a>
      <aside className="border-b border-border bg-card/70 px-4 pt-4 pb-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-6 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-5 lg:py-7">
        <div className="mb-4 flex items-center justify-between gap-3 lg:mb-0">
          <Link href={paths.home()} aria-label="PapuPay" className="rounded-xl outline-none focus-visible:outline-3 focus-visible:outline-leaf">
            <Logo className="[&_svg]:size-8 [&>span]:text-[1.45rem]" />
          </Link>
          <LanguageMenu locale={locale} label={t.shell.languageLabel} />
        </div>
        {user.isPlatformAdmin ? (
          <AdminNav label={t.shell.admin} navLabel={t.shell.navLabel} />
        ) : (
          <MemberNav
            merchants={merchants.map((merchant) => ({ ...merchant, canEdit: canEditSettings(merchant.role as never) }))}
            labels={merchantNavLabels(t)}
            roleNames={roleNames}
            merchantLabel={t.shell.merchant}
            yourMerchantsLabel={t.shell.yourMerchants}
          />
        )}
        <div className="mt-auto hidden border-t border-border pt-5 lg:block">
          <p className="text-xs text-muted-foreground">{t.shell.signedInAs}</p>
          <p className="truncate text-sm font-semibold" title={user.email}>
            {user.email}
          </p>
          <form action={signOut} className="mt-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full px-1 text-sm font-semibold text-leaf/75 outline-none hover:text-leaf focus-visible:outline-3 focus-visible:outline-leaf"
            >
              <LogOut aria-hidden="true" className="size-4" />
              {t.shell.signOut}
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Shown once, on the first load, while the session is read. Later navigations keep the shell. */
export function AppShellSkeleton() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_1fr]" aria-busy="true">
      <div className="hidden gap-3 border-r border-border bg-card/70 px-5 py-7 lg:grid lg:content-start">
        <Skeleton className="h-9 w-36 rounded-xl" />
        <Skeleton className="mt-6 h-10 rounded-2xl" />
        <Skeleton className="h-10 rounded-2xl" />
        <Skeleton className="h-10 rounded-2xl" />
      </div>
      <ContentSkeleton />
    </div>
  );
}

/** The content column: one main landmark, a readable width, and a short fade-in. */
export function ContentArea({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main id="content" tabIndex={-1} className="px-4 py-8 outline-none sm:px-8 lg:px-12 lg:py-12">
      <div className={`mx-auto animate-in duration-300 fade-in ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</div>
    </main>
  );
}

/** Placeholder for the content column while a page loads. */
export function ContentSkeleton({ wide = false }: { wide?: boolean }) {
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
}

