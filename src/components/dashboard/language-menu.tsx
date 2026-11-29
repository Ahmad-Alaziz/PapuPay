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
import { dashboardLocaleNames, dashboardLocales, type DashboardLocale } from "@/merchant/i18n/config";

/** Languages listed in their own script; no flags, since flags stand for countries, not languages. */
export function LanguageMenu({ locale, label }: { locale: DashboardLocale; label: string }) {
  const [pending, startTransition] = useTransition();

  function choose(next: DashboardLocale) {
    if (next === locale) return;
    const form = new FormData();
    form.set("locale", next);
    startTransition(() => setDashboardLocale(form));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${dashboardLocaleNames[locale]}`}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-leaf/[0.06] px-3 text-xs font-bold tracking-wide text-leaf uppercase outline-none hover:bg-leaf/10 focus-visible:outline-3 focus-visible:outline-leaf data-[state=open]:bg-leaf/10"
      >
        {pending ? (
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <Languages aria-hidden="true" className="size-3.5" />
        )}
        {locale}
        <ChevronDown aria-hidden="true" className="size-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>
        {dashboardLocales.map((code) => (
          <DropdownMenuItem key={code} lang={code} onSelect={() => choose(code)} className="justify-between gap-6">
            <span>{dashboardLocaleNames[code]}</span>
            {code === locale ? <Check aria-hidden="true" className="size-4" /> : (
              <span className="text-xs font-bold text-muted-foreground uppercase">{code}</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
