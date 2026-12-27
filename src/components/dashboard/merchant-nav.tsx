"use client";

import Link, { useLinkStatus } from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  LoaderCircle,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  Palette,
  ScanLine,
  MessageSquareText,
  Stamp,
  Star,
  Users,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { paths, venueSections, type VenueSection } from "@/merchant/paths";
import { cn } from "@/lib/utils";
import { SidebarLabel } from "./shell-client";

/** A small spinner on the link being opened, until its page starts showing. */
export const LinkPending = () => {
  const { pending } = useLinkStatus();
  // In a collapsed sidebar there's no room beside the icon, so it sits in the corner.
  return pending ? (
    <LoaderCircle
      aria-hidden="true"
      className="ml-auto size-3.5 shrink-0 animate-spin opacity-70 lg:group-data-[collapsed=true]/sidebar:absolute lg:group-data-[collapsed=true]/sidebar:top-0.5 lg:group-data-[collapsed=true]/sidebar:right-0.5 lg:group-data-[collapsed=true]/sidebar:size-3"
    />
  ) : null;
};

export interface NavMerchant {
  slug: string;
  name: string;
  venues: { slug: string; name: string }[];
  /** Owners and managers see the settings sections; staff only the overview and the Counter. */
  canEdit: boolean;
  canBill: boolean;
  canManageTeam: boolean;
}

export interface MerchantNavLabels {
  nav: Record<
    | "billing"
    | "overview"
    | "counter"
    | "experience"
    | "branding"
    | "wifi"
    | "reviews"
    | "menu"
    | "loyalty"
    | "team",
    string
  >;
  soon: string;
  venue: string;
  navLabel: string;
}

const sections: {
  key: keyof MerchantNavLabels["nav"];
  icon: LucideIcon;
  settings?: boolean;
  later?: boolean;
}[] = [
  { key: "overview", icon: LayoutDashboard },
  // Everyone stamps; staff see only these two.
  { key: "counter", icon: ScanLine },
  { key: "experience", icon: MessageSquareText, settings: true },
  { key: "branding", icon: Palette, settings: true },
  { key: "wifi", icon: Wifi, settings: true },
  { key: "reviews", icon: Star, settings: true },
  { key: "menu", icon: BookOpen, settings: true },
  { key: "loyalty", icon: Stamp, settings: true },
  { key: "billing", icon: CreditCard, settings: true },
  { key: "team", icon: Users, settings: true },
];

const isVenueSection = (key: string): key is VenueSection =>
  (venueSections as readonly string[]).includes(key);

/** A sidebar item; in a collapsed sidebar, a centred square around its icon. */
export const navItemClass =
  "relative flex shrink-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors outline-none focus-visible:outline-3 focus-visible:outline-leaf lg:whitespace-normal lg:group-data-[collapsed=true]/sidebar:mx-auto lg:group-data-[collapsed=true]/sidebar:size-11 lg:group-data-[collapsed=true]/sidebar:justify-center lg:group-data-[collapsed=true]/sidebar:p-0";

export interface MerchantNavProps {
  merchant: NavMerchant;
  labels: MerchantNavLabels;
}

/**
 * A merchant's sections. Venue settings open the venue in the address, or the
 * first venue when none is selected yet. Stays mounted between pages, so only
 * the highlighted item changes.
 */
export const MerchantNav = ({ merchant, labels }: MerchantNavProps) => {
  const pathname = usePathname();
  const params = useParams<{ venue?: string }>();
  const venue = merchant.venues.find((v) => v.slug === params.venue) ?? merchant.venues[0];
  // Switching venue keeps the section open; staff land on the Counter.
  const openSection = pathname.split("/")[4];
  const switchTo: VenueSection = isVenueSection(openSection)
    ? openSection
    : merchant.canEdit
      ? "branding"
      : "counter";

  const hrefFor = (key: keyof MerchantNavLabels["nav"]) => {
    if (key === "overview") return paths.organization(merchant.slug);
    if (key === "team") return paths.team(merchant.slug);
    if (isVenueSection(key) && venue) return paths.venue(merchant.slug, venue.slug, key);
    return null;
  };

  return (
    // minmax(0, 1fr): grid cells may shrink, so the nav row scrolls on phones instead of widening the page.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {merchant.venues.length > 1 ? (
        <nav
          aria-label={labels.venue}
          className="rounded-2xl bg-muted/70 p-3 lg:group-data-[collapsed=true]/sidebar:hidden"
        >
          <p className="px-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {labels.venue}
          </p>
          <ul className="mt-1.5 flex gap-1 overflow-x-auto lg:grid lg:overflow-visible">
            {merchant.venues.map((option) => (
              <li key={option.slug} className="max-lg:max-w-52 max-lg:shrink-0">
                <Link
                  href={paths.venue(merchant.slug, option.slug, switchTo)}
                  aria-current={option.slug === venue?.slug ? "true" : undefined}
                  className="block truncate rounded-lg px-2 py-1 text-sm font-semibold hover:bg-leaf/[0.07] aria-[current=true]:bg-leaf aria-[current=true]:text-cream"
                >
                  {option.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <nav aria-label={labels.navLabel}>
        <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
          {sections
            .filter((section) => section.key !== "team" || merchant.canManageTeam)
            .filter((section) => section.key !== "billing" || merchant.canBill)
            .filter((section) => merchant.canEdit || !section.settings)
            .map(({ key, icon: Icon, later }) => {
              const href = later ? null : hrefFor(key);
              const active =
                href !== null &&
                (key === "overview" ? pathname === href : pathname.startsWith(href));
              return (
                <li key={key}>
                  {href ? (
                    <Link
                      href={href}
                      title={labels.nav[key]}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        navItemClass,
                        active ? "bg-leaf text-cream" : "text-leaf hover:bg-leaf/[0.07]",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                      <SidebarLabel>{labels.nav[key]}</SidebarLabel>
                      <LinkPending />
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      title={labels.nav[key]}
                      className={cn(navItemClass, "text-leaf/45")}
                    >
                      <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                      <SidebarLabel>{labels.nav[key]}</SidebarLabel>
                      <span className="ml-auto shrink-0 rounded-full bg-leaf/[0.06] px-2 py-0.5 text-[0.68rem] font-bold tracking-wide text-leaf/55 uppercase lg:group-data-[collapsed=true]/sidebar:hidden">
                        {labels.soon}
                      </span>
                    </span>
                  )}
                </li>
              );
            })}
        </ul>
      </nav>
    </div>
  );
};
