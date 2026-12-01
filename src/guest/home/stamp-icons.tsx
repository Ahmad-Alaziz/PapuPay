import { Check, Coffee, Heart, Star } from "papu-guest-icons";
import type { ReactNode } from "react";

// What an earned stamp shows on a loyalty card. The merchant picks one in the
// loyalty setup; "finger-heart" is the default.

export const stampIcons = ["finger-heart", "heart", "star", "coffee", "check", "logo"] as const;
export type StampIcon = (typeof stampIcons)[number];

export const isStampIcon = (value: unknown): value is StampIcon =>
  typeof value === "string" && (stampIcons as readonly string[]).includes(value);

interface IconProps {
  size?: number;
}

/**
 * Thumb and index finger crossed into a little heart. The hand takes the text
 * colour; the gap between the fingers is the stamp's colour (--lcf-text on a card).
 */
export const FingerHeart = ({ size = 16 }: IconProps) => {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="12.5" width="10" height="9" rx="3" fill="currentColor" />
      <g fill="none" strokeLinecap="round">
        <path d="M9.2 13.4 13.4 7.6" stroke="currentColor" strokeWidth="3.3" />
        <path d="M14.6 15.2 13.3 8.4" stroke="var(--lcf-text, #fff)" strokeWidth="3.3" />
        <path d="M14.6 15.2 13.3 8.4" stroke="currentColor" strokeWidth="2.2" />
        <path d="M4.6 16.2h5.2M4.6 18.9h5.2" stroke="var(--lcf-text, #fff)" strokeWidth="0.9" />
      </g>
      <path
        d="M18 4.6c-.6-1.1-2.3-.9-2.3.3 0 .9 1.3 1.7 2.3 2.4.9-.7 2.3-1.5 2.3-2.4 0-1.2-1.7-1.4-2.3-.3Z"
        fill="var(--vh-accent, #ff762f)"
      />
    </svg>
  );
};

/** The icon for a built-in choice (the logo is drawn by the card itself). */
export const stampGlyph = (icon: Exclude<StampIcon, "logo">, size = 16): ReactNode => {
  switch (icon) {
    case "heart":
      return <Heart size={size} strokeWidth={2.1} fill="currentColor" />;
    case "star":
      return <Star size={size} strokeWidth={2.1} fill="currentColor" />;
    case "coffee":
      return <Coffee size={size} strokeWidth={2.1} />;
    case "check":
      return <Check size={size} strokeWidth={2.6} />;
    default:
      return <FingerHeart size={size + 9} />;
  }
};
