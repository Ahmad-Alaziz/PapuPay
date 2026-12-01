"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface FeatureIndexItem {
  id: string;
  label: string;
  /** Tailwind background class for the item's dot. */
  dot: string;
}

export interface FeatureIndexProps {
  label: string;
  note: string;
  items: FeatureIndexItem[];
}

/** The features' table of contents: sticky beside them on wide screens, marking the one in view. */
export const FeatureIndex = ({ label, note, items }: FeatureIndexProps) => {
  const [current, setCurrent] = useState(items[0]?.id);
  const ids = items.map((item) => item.id).join(" ");

  useEffect(() => {
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // The first module crossing the band in the middle of the screen.
        const first = ids.split(" ").find((id) => visible.has(id));
        if (first) setCurrent(first);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    for (const id of ids.split(" ")) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [ids]);

  return (
    <nav aria-label={label} className="lg:sticky lg:top-28 lg:self-start">
      <ol className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:flex-col lg:gap-0 lg:overflow-visible">
        {items.map((item, index) => {
          const active = item.id === current;
          return (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                aria-current={active || undefined}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-leaf/60 transition-colors hover:text-leaf aria-[current=true]:text-leaf max-lg:bg-white/60 max-lg:aria-[current=true]:bg-white lg:rounded-none lg:border-t lg:border-leaf/15 lg:px-0 lg:py-4 lg:text-base",
                  index === items.length - 1 && "lg:border-b",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2.5 shrink-0 rounded-full opacity-45 transition-opacity group-aria-[current=true]:opacity-100",
                    item.dot,
                  )}
                />
                <span className="whitespace-nowrap">{item.label}</span>
                <span
                  aria-hidden="true"
                  className="ml-auto hidden font-mono text-xs text-leaf/40 tabular-nums lg:block"
                >
                  0{index + 1}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 hidden text-sm leading-relaxed text-muted-foreground lg:block">{note}</p>
    </nav>
  );
};
