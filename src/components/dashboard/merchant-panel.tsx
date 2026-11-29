import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { OrganizationContext } from "@/merchant/auth/organization";
import type { DashboardDictionary } from "@/merchant/i18n";
import { paths } from "@/merchant/paths";
import { merchantNavLabels } from "./app-shell";
import { MerchantNav } from "./merchant-nav";

/**
 * The second panel a platform admin gets inside a merchant: the merchant's own
 * sections, beside the admin's main sidebar, which doesn't change.
 */
export function MerchantPanel({ context, t }: { context: OrganizationContext; t: DashboardDictionary }) {
  const { organization } = context;
  return (
    <aside className="border-b border-border bg-muted/40 px-4 pt-4 pb-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-5 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-4 lg:py-7">
      <div className="mb-4 lg:mb-0">
        <Link
          href={paths.home()}
          className="inline-flex items-center gap-1.5 rounded-full text-xs font-semibold text-muted-foreground outline-none hover:text-leaf focus-visible:outline-3 focus-visible:outline-leaf"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {t.shell.admin}
        </Link>
        <p className="mt-3 font-heading text-lg leading-tight font-bold">{organization.name}</p>
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-leaf px-2.5 py-1 text-[0.7rem] font-bold text-cream">
          <ShieldCheck aria-hidden="true" className="size-3.5" />
          {t.shell.viewingAsAdmin}
        </p>
      </div>
      <MerchantNav
        merchant={{
          slug: organization.slug,
          name: organization.name,
          venues: organization.venues.map(({ slug, name }) => ({ slug, name })),
          canEdit: true,
        }}
        labels={merchantNavLabels(t)}
      />
    </aside>
  );
}
