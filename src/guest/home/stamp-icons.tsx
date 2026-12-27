import { Check, Coffee, Heart, Star } from "papu-guest-icons";
import type { ReactNode } from "react";

// What an earned stamp shows on a loyalty card. The merchant picks one in the
// loyalty setup; "finger-heart" is the default.

export const stampIcons = ["finger-heart", "heart", "star", "coffee", "check", "logo"] as const;
export type StampIcon = (typeof stampIcons)[number];

export const isStampIcon = (value: unknown): value is StampIcon =>
  typeof value === "string" && (stampIcons as readonly string[]).includes(value);

// Keep the original branded seal and animation until a venue chooses its own icon.
export const customStampIcon = (value: unknown) =>
  isStampIcon(value) && value !== "finger-heart" ? value : null;

interface IconProps {
  size?: number;
}

/** Where the finger-heart artwork lives; drawn through a CSS mask so it takes the text colour. */
export const fingerHeartSrc = "/assets/icons/finger-heart.svg";

/** Thumb and index finger crossed into a little heart (public/assets/icons/finger-heart.svg). */
export const FingerHeart = ({ size = 16 }: IconProps) => {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: size,
        height: size,
        backgroundColor: "currentColor",
        WebkitMask: `url(${fingerHeartSrc}) center / contain no-repeat`,
        mask: `url(${fingerHeartSrc}) center / contain no-repeat`,
      }}
    />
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
      return <FingerHeart size={size + 3} />;
  }
};
