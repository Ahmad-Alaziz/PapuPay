"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Languages, LoaderCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { localeCookie, localeNames, locales, type Locale } from "@/i18n/config";

interface Props {
  locale: Locale;
  label: string;
  className?: string;
}

const rememberLocale = (locale: Locale) => {
  document.cookie = `${localeCookie}=${locale}; path=/; max-age=31536000; samesite=lax`;
};

/**
 * The same picker as the dashboard: each language in its own script, no flags.
 * The address includes the language of the landing page.
 */
export const LanguageSwitcher = ({ locale, label, className }: Props) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (next: Locale) => {
    if (next === locale) return;
    rememberLocale(next);
    startTransition(() => router.push(`/${next}`));
  };

  return (
    <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
      <DropdownMenuTrigger
        aria-label={`${label}: ${localeNames[locale]}`}
        disabled={pending}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full bg-leaf/[0.06] px-3 text-xs font-bold tracking-wide text-leaf uppercase outline-none hover:bg-leaf/10 focus-visible:outline-3 focus-visible:outline-leaf disabled:opacity-70 data-[state=open]:bg-leaf/10",
          className,
        )}
      >
        {pending ? (
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <Languages aria-hidden="true" className="size-3.5" />
        )}
        {locale}
        <ChevronDown aria-hidden="true" className="size-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>
        {locales.map((code) => (
          <DropdownMenuItem
            key={code}
            lang={code}
            onSelect={() => choose(code)}
            className="justify-between gap-6"
          >
            <span>{localeNames[code]}</span>
            {code === locale ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <span className="text-xs font-bold text-muted-foreground uppercase">{code}</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
