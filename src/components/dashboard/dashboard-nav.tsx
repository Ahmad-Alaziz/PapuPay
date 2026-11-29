import Link from "next/link";
import {
  BookOpen,
  LayoutDashboard,
  Palette,
  Rocket,
  ShieldCheck,
  Stamp,
  Star,
  Users,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import type { DashboardDictionary } from "@/merchant/i18n";
import { paths, venueSections, type VenueSection } from "@/merchant/paths";
import { cn } from "@/lib/utils";

export type DashboardSection = keyof DashboardDictionary["nav"] | "admin";

type Item = { key: keyof DashboardDictionary["nav"]; icon: LucideIcon; settings?: boolean };

const sections: Item[] = [
  { key: "overview", icon: LayoutDashboard },
  { key: "branding", icon: Palette, settings: true },
  { key: "wifi", icon: Wifi, settings: true },
  { key: "reviews", icon: Star, settings: true },
  { key: "menu", icon: BookOpen, settings: true },
  { key: "loyalty", icon: Stamp, settings: true },
  { key: "team", icon: Users, settings: true },
  { key: "publish", icon: Rocket, settings: true },
];

const isVenueSection = (key: string): key is VenueSection => (venueSections as readonly string[]).includes(key);

const itemClass =
  "flex shrink-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap lg:whitespace-normal";

function NavLink({ href, active, icon: Icon, children }: { href: string; active: boolean; icon: LucideIcon; children: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        itemClass,
        "transition-colors outline-none focus-visible:outline-3 focus-visible:outline-leaf",
        active ? "bg-leaf text-cream" : "text-leaf hover:bg-leaf/[0.07]",
      )}
    >
      <Icon aria-hidden="true" className="size-4.5 shrink-0" />
      {children}
    </Link>
  );
}

/**
 * Café sections link inside the café in the address (and its venue). Sections
 * not built yet render as disabled items. Without a café (the PapuPay team's
 * home) only the merchant list is shown.
 */
export function DashboardNav({
  t,
  current,
  organizationSlug,
  venueSlug,
  showSettings,
  showAdmin,
}: {
  t: DashboardDictionary;
  current: DashboardSection;
  organizationSlug?: string;
  venueSlug?: string;
  showSettings: boolean;
  showAdmin: boolean;
}) {
  const hrefFor = (key: Item["key"]) => {
    if (!organizationSlug) return undefined;
    if (key === "overview") return paths.organization(organizationSlug);
    if (key === "team") return paths.team(organizationSlug);
    if (isVenueSection(key) && venueSlug) return paths.venue(organizationSlug, venueSlug, key);
    return undefined;
  };

  return (
    <nav aria-label={t.shell.navLabel}>
      <ul className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
        {organizationSlug
          ? sections
              .filter((section) => showSettings || !section.settings)
              .map(({ key, icon: Icon }) => {
                const href = hrefFor(key);
                return (
                  <li key={key}>
                    {href ? (
                      <NavLink href={href} active={key === current} icon={Icon}>
                        {t.nav[key]}
                      </NavLink>
                    ) : (
                      <span aria-disabled="true" className={cn(itemClass, "text-leaf/45")}>
                        <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                        {t.nav[key]}
                        <span className="ml-auto shrink-0 rounded-full bg-leaf/[0.06] px-2 py-0.5 text-[0.68rem] font-bold tracking-wide text-leaf/55 uppercase">
                          {t.shell.soon}
                        </span>
                      </span>
                    )}
                  </li>
                );
              })
          : null}
        {showAdmin ? (
          <li className={organizationSlug ? "lg:mt-4 lg:border-t lg:border-border lg:pt-4" : undefined}>
            <NavLink href={paths.home()} active={current === "admin"} icon={ShieldCheck}>
              {t.shell.admin}
            </NavLink>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
