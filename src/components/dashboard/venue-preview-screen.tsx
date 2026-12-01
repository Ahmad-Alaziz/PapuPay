"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, Globe2 } from "lucide-react";
import { VenueHome, type VenueHomeData } from "@/guest/home/VenueHome";
import type { Language } from "@/guest/catalog";
import { SwapTarget } from "./preview-swap";

// The real guest home, rendered at a phone's size and scaled into the frame,
// so merchants see exactly what guests will.
const phone = { width: 375, height: 812 };

/** The phone's status bar and Dynamic Island cover the top of the screen. */
const screenVariables = {
  "--vh-screen-height": `${phone.height}px`,
  "--vh-top-inset": "44px",
  "--vh-bottom-inset": "20px",
} as CSSProperties;

export interface VenuePreviewScreenProps {
  data: VenueHomeData;
  language: Language;
  /** Changes with the theme or font, so the whole screen swipes. */
  themeKey: string;
}

interface LanguagePillProps {
  language: Language;
}

/** The language switcher as guests see it (not interactive here). */
const LanguagePill = ({ language }: LanguagePillProps) => {
  return (
    <span className="papu-language">
      <Globe2 size={16} aria-hidden="true" />
      <span>{language.toUpperCase()}</span>
      <ChevronDown size={13} aria-hidden="true" />
    </span>
  );
};

export const VenuePreviewScreen = ({ data, language, themeKey }: VenuePreviewScreenProps) => {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setScale(element.clientWidth / phone.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={frame}
      className="relative w-full overflow-hidden"
      style={{ aspectRatio: `${phone.width} / ${phone.height}`, background: data.theme.background }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ width: phone.width, height: phone.height, transform: `scale(${scale})` }}
      >
        <SwapTarget part="theme" value={themeKey} className="h-full overflow-hidden">
          <VenueHome
            data={data}
            language={language}
            languageControl={<LanguagePill language={language} />}
            showUnavailable
            style={screenVariables}
            wrapPart={(part, value, node) => (
              <SwapTarget part={part} value={value}>
                {node}
              </SwapTarget>
            )}
          />
        </SwapTarget>
      </div>
    </div>
  );
};
