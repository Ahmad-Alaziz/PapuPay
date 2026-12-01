"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle, Search } from "lucide-react";

export interface MerchantSearchProps {
  initial: string;
  label: string;
  placeholder: string;
}

/**
 * Filters the merchant list by name as you type (after a short pause). It's a
 * normal GET form underneath, so Enter works without JavaScript too.
 */
export const MerchantSearch = ({ initial, label, placeholder }: MerchantSearchProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(initial);
  const [pending, startTransition] = useTransition();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const query = value.trim();
      startTransition(() =>
        router.replace(query ? `${pathname}?q=${encodeURIComponent(query)}` : pathname, {
          scroll: false,
        }),
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [value, pathname, router]);

  return (
    <form
      role="search"
      action={pathname}
      className="relative"
      onSubmit={(event) => event.preventDefault()}
    >
      <label htmlFor="merchant-search" className="sr-only">
        {label}
      </label>
      {pending ? (
        <LoaderCircle
          aria-hidden="true"
          className="absolute top-1/2 left-4 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
        />
      ) : (
        <Search
          aria-hidden="true"
          className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
      )}
      <input
        id="merchant-search"
        name="q"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="h-11 w-full rounded-full border border-border bg-white/70 pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:border-leaf focus-visible:ring-3 focus-visible:ring-leaf/20"
      />
    </form>
  );
};
