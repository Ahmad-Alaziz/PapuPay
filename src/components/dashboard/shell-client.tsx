"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from "lucide-react";
import { useDictionary } from "./dictionary-context";
import { cn } from "@/lib/utils";
import { sidebarCookie } from "./sidebar-state";

// Collapsible sidebars. The state lives in a cookie so the server renders the
// right width on the next visit, without a flash of the wrong layout.

const CollapsedContext = createContext(false);

/** Whether the surrounding sidebar is collapsed to icons. */
export const useCollapsed = () => {
  return useContext(CollapsedContext);
};

export interface CollapsibleSidebarProps {
  id: keyof typeof sidebarCookie;
  initiallyCollapsed: boolean;
  /** Tailwind width class when expanded, e.g. "lg:w-[16.5rem]". */
  expandedWidth: string;
  className?: string;
  children: ReactNode;
}

export const CollapsibleSidebar = ({
  id,
  initiallyCollapsed,
  expandedWidth,
  className,
  children,
}: CollapsibleSidebarProps) => {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const { t } = useDictionary();

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${sidebarCookie[id]}=${next ? "collapsed" : "open"}; path=/dashboard; max-age=31536000; samesite=lax`;
  };

  return (
    <CollapsedContext value={collapsed}>
      <aside
        data-collapsed={collapsed}
        className={cn(
          "group/sidebar relative border-b border-border px-4 pt-4 pb-3 lg:sticky lg:top-(--strip-height) lg:flex lg:h-[calc(100dvh-var(--strip-height))] lg:shrink-0 lg:flex-col lg:gap-6 lg:overflow-x-hidden lg:overflow-y-auto lg:border-r lg:border-b-0 lg:py-7 lg:transition-[width] lg:duration-200",
          className,
          // After className, so both sidebars share the same icon rail when collapsed.
          collapsed ? "lg:w-[4.75rem] lg:items-center lg:px-3" : cn(expandedWidth, "lg:px-5"),
        )}
      >
        {/* Top-right corner when open; top of the icon rail when collapsed. */}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t.shell.expand : t.shell.collapse}
          title={collapsed ? t.shell.expand : t.shell.collapse}
          className="hidden size-8 shrink-0 place-items-center rounded-full text-leaf/60 outline-none hover:bg-leaf/[0.07] hover:text-leaf focus-visible:outline-3 focus-visible:outline-leaf lg:absolute lg:top-3 lg:right-3 lg:grid lg:group-data-[collapsed=true]/sidebar:static lg:group-data-[collapsed=true]/sidebar:mx-auto"
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden="true" className="size-4" />
          ) : (
            <PanelLeftClose aria-hidden="true" className="size-4" />
          )}
        </button>
        {children}
      </aside>
    </CollapsedContext>
  );
};

export interface SidebarLabelProps {
  children: ReactNode;
  className?: string;
}

/** Text in a sidebar that gives way to icons when it's collapsed (still read by screen readers). */
export const SidebarLabel = ({ children, className }: SidebarLabelProps) => {
  return (
    <span
      className={cn("min-w-0 truncate group-data-[collapsed=true]/sidebar:lg:sr-only", className)}
    >
      {children}
    </span>
  );
};

// The strip across the top of the page while a platform admin works inside a
// merchant, like Stripe's test-mode banner. The merchant layout announces the
// merchant; the strip lives in the shell so it spans both sidebars.

const AdminModeContext = createContext<{
  merchant: { slug: string; name: string } | null;
  set: (m: { slug: string; name: string } | null) => void;
}>({
  merchant: null,
  set: () => {},
});

export interface AdminModeProviderProps {
  children: ReactNode;
}

export const AdminModeProvider = ({ children }: AdminModeProviderProps) => {
  const [merchant, set] = useState<{ slug: string; name: string } | null>(null);
  return <AdminModeContext value={{ merchant, set }}>{children}</AdminModeContext>;
};

export interface AdminModeAnnouncerProps {
  slug: string;
  name: string;
}

/** Rendered by a merchant's layout for platform admins: turns the strip on while it's mounted. */
export const AdminModeAnnouncer = ({ slug, name }: AdminModeAnnouncerProps) => {
  const { set } = useContext(AdminModeContext);
  useEffect(() => {
    set({ slug, name });
    return () => set(null);
  }, [slug, name, set]);
  return null;
};

export const AdminStrip = () => {
  const { merchant } = useContext(AdminModeContext);
  const { t } = useDictionary();
  const [dismissed, setDismissed] = useState<string[]>([]);
  if (!merchant || dismissed.includes(merchant.slug)) return null;
  // Blue, unlike anything else in the dashboard, and pinned to the top while scrolling.
  // Its height is --strip-height, which the sidebars use to sit below it.
  return (
    <div
      role="status"
      data-admin-strip=""
      className="sticky top-0 z-40 flex h-(--strip-height) items-center justify-center gap-3 bg-[#2557d6] px-4 text-center text-sm font-semibold text-white shadow-[0_1px_0_rgb(0_0_0/0.08)]"
    >
      <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
      <p className="min-w-0 truncate">{t.shell.adminStrip(merchant.name)}</p>
      <button
        type="button"
        onClick={() => setDismissed((current) => [...current, merchant.slug])}
        aria-label={t.shell.dismiss}
        className="grid size-6 shrink-0 place-items-center rounded-full outline-none hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
};
