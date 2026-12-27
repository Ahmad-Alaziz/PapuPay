import type { OrganizationContext } from "@/merchant/auth/organization";
import type { DashboardDictionary } from "@/merchant/i18n";
import { merchantNavLabels } from "./app-shell";
import { MerchantNav } from "./merchant-nav";
import { AdminModeAnnouncer, CollapsibleSidebar, SidebarLabel } from "./shell-client";

export interface MerchantPanelProps {
  context: OrganizationContext;
  t: DashboardDictionary;
  collapsed: boolean;
}

/**
 * The second panel a platform admin gets inside a merchant: the merchant's own
 * sections, beside the admin's main sidebar, which doesn't change. It also
 * turns on the admin strip across the top of the page.
 */
export const MerchantPanel = ({ context, t, collapsed }: MerchantPanelProps) => {
  const { organization } = context;
  return (
    <CollapsibleSidebar
      id="merchant"
      initiallyCollapsed={collapsed}
      expandedWidth="lg:w-[15rem]"
      className="bg-muted/40 lg:gap-5"
    >
      <AdminModeAnnouncer slug={organization.slug} name={organization.name} />
      <p
        className="mb-4 pr-8 font-heading text-lg leading-tight font-bold lg:mt-6 lg:mb-0 lg:pr-0 lg:group-data-[collapsed=true]/sidebar:mt-0"
        title={organization.name}
      >
        <SidebarLabel className="block">{organization.name}</SidebarLabel>
        <span
          aria-hidden="true"
          className="mx-auto hidden size-9 place-items-center rounded-xl bg-leaf text-sm text-cream lg:group-data-[collapsed=true]/sidebar:grid"
        >
          {organization.name.slice(0, 1).toUpperCase()}
        </span>
      </p>
      <MerchantNav
        merchant={{
          slug: organization.slug,
          name: organization.name,
          venues: organization.venues.map(({ slug, name }) => ({ slug, name })),
          canEdit: true,
          canBill: true,
          canManageTeam: true,
        }}
        labels={merchantNavLabels(t)}
      />
    </CollapsibleSidebar>
  );
};
