import { Suspense } from "react";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { MerchantPanel } from "@/components/dashboard/merchant-panel";
import { requireOrganization } from "@/merchant/auth/organization";
import { getDashboardDictionary } from "@/merchant/i18n";

// Everything under /dashboard/<merchant>. Checks access once for the whole
// merchant (pages check again for their own needs), and gives platform admins
// the merchant's navigation as a second panel beside their main sidebar.
export default function MerchantLayout({ children, params }: LayoutProps<"/dashboard/[org]">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Merchant params={params}>{children}</Merchant>
    </Suspense>
  );
}

async function Merchant({ children, params }: Pick<LayoutProps<"/dashboard/[org]">, "children" | "params">) {
  const context = await requireOrganization((await params).org);
  if (!context.viaPlatformAdmin) return children;
  const { t } = await getDashboardDictionary();
  return (
    <div className="lg:grid lg:grid-cols-[15rem_1fr]">
      <MerchantPanel context={context} t={t} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
