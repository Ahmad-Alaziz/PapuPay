import { Bricolage_Grotesque, DM_Sans, Manrope } from "next/font/google";

// The fonts a venue can choose in the dashboard (src/merchant/venue-rules.ts).
// Loaded by both the guest app and the dashboard, so the phone preview shows
// the same type guests see. Load only the font selected by the venue.
// "serif" and "system" use the device’s own fonts.

const bricolage = Bricolage_Grotesque({
  variable: "--font-venue-bricolage",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  preload: false,
});

const dmSans = DM_Sans({
  variable: "--font-venue-dm-sans",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  preload: false,
});

const manrope = Manrope({
  variable: "--font-venue-manrope",
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
  preload: false,
});

/** Put on <html> so `var(--font-venue-…)` resolves anywhere below it. */
export const venueFontVariables = `${bricolage.variable} ${dmSans.variable} ${manrope.variable}`;
