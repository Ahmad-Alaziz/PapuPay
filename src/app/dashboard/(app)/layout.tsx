import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { AppShell, AppShellSkeleton } from "@/components/dashboard/app-shell";
import { sidebarCookie } from "@/components/dashboard/sidebar-state";
import { canManageTeam } from "@/merchant/auth/organization";
import { requireUser } from "@/merchant/auth/session";
import { db } from "@/merchant/db";
import { getDashboardDictionary } from "@/merchant/i18n";

// Signed-in pages share this shell. Layouts stay mounted between pages, so the
// sidebar doesn't reload; each page streams its own content with a skeleton.
interface SignedInLayoutProps {
  children: ReactNode;
}

const SignedInLayout = ({ children }: SignedInLayoutProps) => {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
};

export default SignedInLayout;

interface ShellProps {
  children: ReactNode;
}

const Shell = async ({ children }: ShellProps) => {
  const user = await requireUser();
  const [{ locale, t }, cookieStore] = await Promise.all([getDashboardDictionary(), cookies()]);
  const collapsed = cookieStore.get(sidebarCookie.primary)?.value === "collapsed";
  // Café members navigate their own merchants from the main sidebar; the PapuPay
  // team gets a second panel per merchant instead (see [org]/layout.tsx).
  const venues = user.isPlatformAdmin
    ? []
    : await db.venue.findMany({
        where: {
          OR: user.memberships.map((m) => ({
            organizationId: m.organization.id,
            ...(m.venueId ? { id: m.venueId } : {}),
          })),
        },
        select: { organizationId: true, slug: true, name: true },
        orderBy: { createdAt: "asc" },
      });
  const merchants = user.memberships.map((m) => ({
    slug: m.organization.slug,
    name: m.organization.name,
    role: m.role,
    canManageTeam: canManageTeam(m.role, m.venueId),
    venues: venues
      .filter((v) => v.organizationId === m.organization.id)
      .map(({ slug, name }) => ({ slug, name })),
  }));

  return (
    <AppShell user={user} merchants={merchants} locale={locale} t={t} collapsed={collapsed}>
      {children}
    </AppShell>
  );
};
