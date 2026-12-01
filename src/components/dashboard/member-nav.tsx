"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { paths } from "@/merchant/paths";
import { cn } from "@/lib/utils";
import {
  LinkPending,
  MerchantNav,
  navItemClass,
  type MerchantNavLabels,
  type NavMerchant,
} from "./merchant-nav";
import { SidebarLabel } from "./shell-client";

export interface MemberNavProps {
  merchants: (NavMerchant & { role: string })[];
  labels: MerchantNavLabels;
  roleNames: Record<string, string>;
  merchantLabel: string;
  yourMerchantsLabel: string;
}

/**
 * Main sidebar for café members: the merchant in the address with its sections,
 * and links to their other merchants. On the home page, just the list.
 */
export const MemberNav = ({
  merchants,
  labels,
  roleNames,
  merchantLabel,
  yourMerchantsLabel,
}: MemberNavProps) => {
  const params = useParams<{ org?: string }>();
  const current = merchants.find((merchant) => merchant.slug === params.org);
  const others = merchants.filter((merchant) => merchant !== current);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {current ? (
        <>
          <div className="hidden rounded-2xl bg-muted/70 p-4 lg:block lg:group-data-[collapsed=true]/sidebar:hidden">
            <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
              {merchantLabel}
            </p>
            <p className="mt-1 font-heading text-lg leading-tight font-bold">{current.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{roleNames[current.role]}</p>
          </div>
          <MerchantNav merchant={current} labels={labels} />
        </>
      ) : null}
      {others.length > 0 ? (
        <nav
          aria-label={yourMerchantsLabel}
          className={cn(
            current && "hidden lg:block",
            "lg:group-data-[collapsed=true]/sidebar:hidden",
          )}
        >
          <p className="mb-1.5 px-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {yourMerchantsLabel}
          </p>
          <ul className="grid gap-1">
            {others.map((merchant) => (
              <li key={merchant.slug}>
                <Link
                  href={paths.organization(merchant.slug)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold hover:bg-leaf/[0.07]"
                >
                  <span className="truncate">{merchant.name}</span>
                  <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 opacity-50" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
};

export interface AdminNavProps {
  label: string;
  navLabel: string;
}

/** Main sidebar for the PapuPay team. "Merchants" stays highlighted while inside one. */
export const AdminNav = ({ label, navLabel }: AdminNavProps) => {
  const pathname = usePathname();
  const atHome = pathname === paths.home();
  return (
    <nav aria-label={navLabel}>
      <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
        <li>
          <Link
            href={paths.home()}
            title={label}
            aria-current={atHome ? "page" : undefined}
            className={cn(
              navItemClass,
              atHome ? "bg-leaf text-cream" : "bg-leaf/[0.07] text-leaf hover:bg-leaf/[0.12]",
            )}
          >
            <ShieldCheck aria-hidden="true" className="size-4.5 shrink-0" />
            <SidebarLabel>{label}</SidebarLabel>
            <LinkPending />
          </Link>
        </li>
      </ul>
    </nav>
  );
};
