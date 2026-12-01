import type { CSSProperties } from "react";

// A venue's theme (from the dashboard) as CSS variables. The guest app and the
// dashboard's phone preview both use this, so they always match.

export interface VenueTheme {
  background: string;
  ink: string;
  accent: string;
  muted: string;
  surface: string;
  font: string;
}

/** Fonts the dashboard offers; the variables come from src/lib/venue-fonts.ts. */
const fontStacks: Record<string, string> = {
  bricolage: "var(--font-venue-bricolage), system-ui, sans-serif",
  "dm-sans": "var(--font-venue-dm-sans), system-ui, sans-serif",
  manrope: "var(--font-venue-manrope), system-ui, sans-serif",
  serif: 'Georgia, "Times New Roman", serif',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

const luminance = (hex: string) => {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

/** Text colour that stays readable on a given background: the theme's ink or white. */
const readableOn = (background: string, ink: string) => {
  const contrast = (a: string, b: string) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  return contrast(background, "#ffffff") >= contrast(background, ink) ? "#ffffff" : ink;
};

export const venueFontStack = (font: string) => fontStacks[font] ?? fontStacks.bricolage;

export const venueThemeStyle = (theme: VenueTheme): CSSProperties => {
  const font = venueFontStack(theme.font);
  return {
    "--vh-paper": theme.background,
    "--vh-ink": theme.ink,
    "--vh-accent": theme.accent,
    "--vh-on-accent": readableOn(theme.accent, theme.ink),
    "--vh-muted": theme.muted,
    "--vh-surface": theme.surface,
    "--vh-font": font,
    fontFamily: font,
  } as CSSProperties;
};
