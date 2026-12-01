import { Suspense } from "react";
import { cookies } from "next/headers";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { MerchantPanel } from "@/components/dashboard/merchant-panel";
import { requireOrganization } from "@/merchant/auth/organization";
import { getDashboardDictionary } from "@/merchant/i18n";
import { sidebarCookie } from "@/components/dashboard/sidebar-state";

// Everything under /dashboard/<merchant>. Checks access once for the whole
// merchant (pages check again for their own needs), and gives platform admins
// the merchant's navigation as a second panel beside their main sidebar.
const MerchantLayout = ({ children, params }: LayoutProps<"/dashboard/[org]">) => {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Merchant params={params}>{children}</Merchant>
    </Suspense>
  );
};

export default MerchantLayout;

const Merchant = async ({
  children,
  params,
}: Pick<LayoutProps<"/dashboard/[org]">, "children" | "params">) => {
  const context = await requireOrganization((await params).org);
  if (!context.viaPlatformAdmin) return children;
  const [{ t }, cookieStore] = await Promise.all([getDashboardDictionary(), cookies()]);
  return (
    <div className="lg:flex">
      <MerchantPanel
        context={context}
        t={t}
        collapsed={cookieStore.get(sidebarCookie.merchant)?.value === "collapsed"}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};
