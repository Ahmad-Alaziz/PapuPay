"use client";

import type { CSSProperties } from "react";
import {
  GuestHome,
  guestAppearance,
  type GuestHomeBalance,
  type GuestHomeVenue,
} from "@/guest/GuestHome";
import type { Language } from "@/guest/catalog";
import { phoneScreen } from "@/components/product/product-phone";
import { SwapTarget } from "./preview-swap";

interface VenuePreviewScreenProps {
  venue: GuestHomeVenue;
  balance: GuestHomeBalance | null;
  language: Language;
}

const viewport = {
  "--guest-viewport-height": `${phoneScreen.height}px`,
  "--guest-inset-top": "44px",
  "--guest-inset-bottom": "20px",
} as CSSProperties;

/** Use a phone-width viewport for the same responsive layout guests see. */
export const VenuePreviewScreen = ({ venue, balance, language }: VenuePreviewScreenProps) => (
  <SwapTarget
    part="theme"
    value={JSON.stringify(venue.theme)}
    frameClassName="h-full"
    className="h-full"
  >
    <div
      className="papu-guest-viewport h-full overflow-y-auto [scrollbar-width:none]"
      style={viewport}
    >
      <div
        className="sweeto-guest"
        data-venue={venue.id}
        data-home-layout="tickets"
        data-preview
        lang={language}
        dir={language === "ar" ? "rtl" : "ltr"}
        style={guestAppearance(venue.theme)}
        inert
      >
        <GuestHome
          venue={venue}
          language={language}
          balance={balance}
          wrapPart={(part, value, node) => (
            <SwapTarget part={part} value={value}>
              {node}
            </SwapTarget>
          )}
        />
      </div>
    </div>
  </SwapTarget>
);
