// The loyalty card's emblem: a faceted diamond in the venue's accent colour.
// Drawn inline so each facet can take a shade of the theme (--vh-accent),
// lighter towards the top, whichever theme the venue picks. Every facet is
// lifted a little towards white so it reads on a card of a similar colour.

const base = "color-mix(in srgb, var(--vh-accent, #e28883) 86%, #fff)";
const side = "color-mix(in srgb, var(--vh-accent, #e28883) 60%, #fff)";
const top = "color-mix(in srgb, var(--vh-accent, #e28883) 32%, #fff)";

export interface DiamondProps {
  className?: string;
}

export const Diamond = ({ className }: DiamondProps) => {
  return (
    <svg className={className} viewBox="0 0 532 477" aria-hidden="true" focusable="false">
      <path
        fill={base}
        d="m266 476.53c-7.81 0-15.21-3.52-20.19-9.6l-239.12-292.22c-7.33-8.96-8.01-21.69-1.67-31.39l85.34-130.65c4.84-7.41 13.06-11.87 21.86-11.87h307.57c8.8 0 17.01 4.46 21.86 11.87l85.33 130.65c6.34 9.7 5.66 22.43-1.67 31.39l-239.12 292.22c-4.98 6.08-12.38 9.6-20.19 9.6z"
      />
      <g fill={side}>
        <path d="m100.32 3.72c-3.97 2.04-7.43 5.08-9.96 8.95l-85.34 130.65c-3.23 4.95-4.63 10.69-4.26 16.32h201.41z" />
        <path d="m329.82 159.64h201.42c0.37-5.63-1.02-11.37-4.26-16.32l-85.34-130.65c-2.53-3.87-5.99-6.91-9.96-8.95z" />
        <path fillRule="evenodd" d="m266 476.59l103.91-316.95h-207.17z" />
      </g>
      <path fill={top} fillRule="evenodd" d="m265.85 0.8l-103.76 158.84h207.82l-103.76-158.84z" />
      <path
        fill="#000"
        opacity={0.1}
        d="m76.42 174.71c-7.32-8.96-8-21.69-1.67-31.39l85.34-130.65c4.84-7.41 13.06-11.87 21.86-11.87h-69.73c-8.8 0-17.02 4.46-21.86 11.87l-85.34 130.65c-6.34 9.7-5.66 22.43 1.67 31.39l239.12 292.22c4.98 6.08-169.39-292.22-169.39-292.22z"
      />
    </svg>
  );
};
