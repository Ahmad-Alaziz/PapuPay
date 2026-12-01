import { PapupayLogo, papupayMarkSrc } from "@/components/brand/papupay-logo";
import { cn } from "@/lib/utils";

// Thin wrappers over the one PapuPay logo (papupay-logo.tsx) for Tailwind pages.

interface MarkProps {
  className?: string;
  title?: string;
}

/** The papaya mark alone, sized by its class (e.g. `size-8`). */
export const PapayaMark = ({ className, title }: MarkProps) => {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small static SVG, same everywhere
    <img
      src={papupayMarkSrc}
      alt={title ?? ""}
      aria-hidden={title ? undefined : true}
      draggable={false}
      className={cn("shrink-0 object-contain", className)}
    />
  );
};

interface LogoProps {
  className?: string;
  /** The mark's height in px. */
  size?: number;
  /** Use on dark backgrounds. */
  inverted?: boolean;
}

/** Mark and wordmark: "papu" green, "pay" papaya orange. */
export const Logo = ({ className, size = 34, inverted = false }: LogoProps) => {
  return <PapupayLogo size={size} inverted={inverted} className={className} />;
};
