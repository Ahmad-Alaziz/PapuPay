"use client";

import { VenueHome, type VenueHomePart } from "@/guest/home/VenueHome";
import type { Locale } from "@/i18n/config";
import { LanguagePill } from "./language-pill";
import { ProductPhone, phoneScreenVariables } from "./product-phone";
import { demoTheme, demoVenue } from "./demo-venue";
import "./product.css";

export interface DemoHomeProps {
  locale: Locale;
  /** The guest's stamps on Café Papaya's card (of 8). */
  stamps?: number;
  /** Changes when a stamp lands, to animate it. */
  freshKey?: string | number;
  /** A part shown being tapped. */
  pressed?: VenueHomePart;
  className?: string;
}

/** Café Papaya's guest home in a phone: the real screen, with made-up data. */
export const DemoHome = ({ locale, stamps = 6, freshKey, pressed, className }: DemoHomeProps) => {
  return (
    <ProductPhone background={demoTheme.background} className={className}>
      <div className="h-full overflow-hidden">
        <VenueHome
          data={demoVenue(locale, stamps, freshKey)}
          language={locale}
          languageControl={<LanguagePill language={locale} />}
          style={phoneScreenVariables}
          wrapPart={(part, _value, node) => (
            <div
              className="demo-part"
              data-part={part}
              data-pressed={pressed === part || undefined}
            >
              {node}
            </div>
          )}
        />
      </div>
    </ProductPhone>
  );
};
