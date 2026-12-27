"use client";

import { instagramHandle } from "@/merchant/instagram";
import type { CSSProperties } from "react";
import {
  GuestHome,
  guestAppearance,
  type GuestHomeBalance,
  type GuestHomeVenue,
} from "@/guest/GuestHome";
import type { Language } from "@/guest/catalog";
import { MenuList } from "@/guest/MenuList";
import { phoneScreen } from "@/components/product/product-phone";
import { themePresets, type ThemePreset } from "@/merchant/venue-rules";
import { SwapTarget, useGuestDraft } from "./preview-swap";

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
export const VenuePreviewScreen = ({
  venue: saved,
  balance,
  language,
}: VenuePreviewScreenProps) => {
  const { draft } = useGuestDraft();
  const menuLanguage = draft.menuLanguage ?? language;
  const showMenu = Boolean(draft.menuItems?.length);
  const previewLanguage = showMenu ? menuLanguage : language;
  const preset = draft.themePreset as ThemePreset | undefined;
  const venue: GuestHomeVenue = {
    ...saved,
    name: draft.venueName ?? saved.name,
    address: draft.address ?? saved.address,
    features: draft.features ?? saved.features,
    bannerMode: draft.bannerMode ?? saved.bannerMode,
    instagram:
      draft.instagram === undefined
        ? saved.instagram
        : draft.features?.instagram
          ? instagramHandle(draft.instagram)
          : null,
    wifiUrl: draft.wifiUrl ?? saved.wifiUrl,
    theme: preset
      ? {
          ...themePresets[preset],
          ...draft.colors,
          motionTheme: preset,
          customFont: draft.font && draft.font !== "theme" ? draft.font : undefined,
        }
      : saved.theme,
  };
  return (
    <SwapTarget
      part="theme"
      value={JSON.stringify(saved.theme)}
      frameClassName="h-full"
      className="h-full"
    >
      <div
        id={showMenu ? "menu-preview" : undefined}
        className="papu-guest-viewport h-full overflow-y-auto [scrollbar-width:none]"
        style={viewport}
      >
        <div
          className="sweeto-guest"
          data-venue={venue.id}
          data-home-layout="tickets"
          data-preview
          lang={previewLanguage}
          dir={previewLanguage === "ar" ? "rtl" : "ltr"}
          style={guestAppearance(venue.theme)}
          inert
        >
          {showMenu && draft.menuItems ? (
            <section className="sweeto-menu-reader papu-dessert-catalog pt-12 pb-6">
              <MenuList items={draft.menuItems} language={previewLanguage} />
            </section>
          ) : (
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
          )}
        </div>
      </div>
    </SwapTarget>
  );
};
