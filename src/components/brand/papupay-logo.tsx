import type { CSSProperties } from "react";

// The one PapuPay logo: the papaya mark (public/assets/papupay-logo.svg) and the
// wordmark, "papu" in the brand green and "pay" in the papaya's orange. Styled
// inline so it works in the guest app too, which doesn't load Tailwind.

export const brandColors = { ink: "#173d2b", papaya: "#ff7938" } as const;

/** Outfit, loaded as --font-outfit by every layout (src/lib/brand-font.ts). */
const wordmarkFont = "var(--font-outfit), ui-sans-serif, system-ui, sans-serif";

export const papupayMarkSrc = "/assets/papupay-logo.svg";

export interface PapupayLogoProps {
  /** The mark's height in px; the wordmark scales with it. */
  size?: number;
  /** Wordmark only, or mark only. */
  variant?: "full" | "wordmark" | "mark";
  /** "papu" in cream instead of green, for dark backgrounds. */
  inverted?: boolean;
  className?: string;
  style?: CSSProperties;
}

export const PapupayLogo = ({
  size = 32,
  variant = "full",
  inverted = false,
  className,
  style,
}: PapupayLogoProps) => {
  return (
    <span
      role="img"
      aria-label="PapuPay"
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size * 0.16,
        lineHeight: 1,
        ...style,
      }}
    >
      {variant !== "wordmark" && (
        // eslint-disable-next-line @next/next/no-img-element -- a small static SVG, same everywhere
        <img
          src={papupayMarkSrc}
          alt=""
          width={Math.round(size * (100 / 104))}
          height={size}
          draggable={false}
          style={{ display: "block", flex: "none" }}
        />
      )}
      {variant !== "mark" && (
        <span
          aria-hidden="true"
          style={{
            fontFamily: wordmarkFont,
            fontSize: size * 0.82,
            fontWeight: 800,
            letterSpacing: "-0.04em",
            color: inverted ? "#fff5e7" : brandColors.ink,
          }}
        >
          papu<span style={{ color: brandColors.papaya }}>pay</span>
        </span>
      )}
    </span>
  );
};
