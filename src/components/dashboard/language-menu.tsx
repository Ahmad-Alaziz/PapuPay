"use client";

import { useTransition } from "react";
import { Check, ChevronDown, Languages, LoaderCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setDashboardLocale } from "@/merchant/actions/locale";
import {
  dashboardLocaleNames,
  dashboardLocales,
  type DashboardLocale,
} from "@/merchant/i18n/config";

export interface LanguageMenuProps {
  locale: DashboardLocale;
  label: string;
  pendingLabel: string;
}

/**
 * Languages listed in their own script; no flags, since flags stand for
 * countries, not languages. Switching re-renders the page on the server in the
 * new language, so the page dims with a message until it arrives.
 */
export const LanguageMenu = ({ locale, label, pendingLabel }: LanguageMenuProps) => {
  const [pending, startTransition] = useTransition();

  const choose = (next: DashboardLocale) => {
    if (next === locale) return;
    const form = new FormData();
    form.set("locale", next);
    startTransition(async () => {
      // The action redraws the page in the new language; the overlay stays until it arrives.
      await setDashboardLocale(form);
    });
  };

  return (
    <>
      <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
        <DropdownMenuTrigger
          aria-label={`${label}: ${dashboardLocaleNames[locale]}`}
          disabled={pending}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-leaf/[0.06] px-3 lg:group-data-[collapsed=true]/sidebar:w-9 lg:group-data-[collapsed=true]/sidebar:justify-center lg:group-data-[collapsed=true]/sidebar:px-0 text-xs font-bold tracking-wide text-leaf uppercase outline-none hover:bg-leaf/10 focus-visible:outline-3 focus-visible:outline-leaf disabled:opacity-70 data-[state=open]:bg-leaf/10"
        >
          {pending ? (
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
          ) : (
            <Languages aria-hidden="true" className="size-3.5" />
          )}
          {/* In a collapsed sidebar only the icon shows. */}
          <span className="lg:group-data-[collapsed=true]/sidebar:hidden">{locale}</span>
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 opacity-60 lg:group-data-[collapsed=true]/sidebar:hidden"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-44">
          <DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>
          {dashboardLocales.map((code) => (
            <DropdownMenuItem
              key={code}
              lang={code}
              onSelect={() => choose(code)}
              className="justify-between gap-6"
            >
              <span>{dashboardLocaleNames[code]}</span>
              {code === locale ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <span className="text-xs font-bold text-muted-foreground uppercase">{code}</span>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {pending ? (
        <div
          role="status"
          className="fixed inset-0 z-50 grid animate-in place-items-center bg-cream/60 backdrop-blur-[2px] duration-200 fade-in"
        >
          <p className="inline-flex items-center gap-2.5 rounded-full bg-leaf px-5 py-2.5 text-sm font-semibold text-cream shadow-lg">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {pendingLabel}
          </p>
        </div>
      ) : null}
    </>
  );
};
