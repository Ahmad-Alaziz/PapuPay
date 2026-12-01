"use client";

import { VenueHome, type VenueHomeData } from "@/guest/home/VenueHome";
import type { Language } from "@/guest/catalog";
import { LanguagePill } from "@/components/product/language-pill";
import { phoneScreenVariables } from "@/components/product/product-phone";
import { SwapTarget } from "./preview-swap";

export interface VenuePreviewScreenProps {
  data: VenueHomeData;
  language: Language;
  /** Changes with the theme or font, so the whole screen swipes. */
  themeKey: string;
}

/** The guest home in the dashboard's phone, each part swiping when a save changes it. */
export const VenuePreviewScreen = ({ data, language, themeKey }: VenuePreviewScreenProps) => {
  return (
    <SwapTarget part="theme" value={themeKey} className="h-full overflow-hidden">
      <VenueHome
        data={data}
        language={language}
        languageControl={<LanguagePill language={language} />}
        showUnavailable
        style={phoneScreenVariables}
        wrapPart={(part, value, node) => (
          <SwapTarget part={part} value={value}>
            {node}
          </SwapTarget>
        )}
      />
    </SwapTarget>
  );
};
