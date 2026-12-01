"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export interface FlipCardProps {
  flipped: boolean;
  front: ReactNode;
  back: ReactNode;
}

/**
 * A card that turns over in 3D. Both sides share one grid cell, so the card is
 * as tall as its taller side and never changes height as it turns. Focus
 * follows the turn.
 */
export const FlipCard = ({ flipped, front, back }: FlipCardProps) => {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const turned = useRef(false);
  // Set after the first turn, so the lift doesn't play when the page loads.
  const [hasTurned, setHasTurned] = useState(false);

  useEffect(() => {
    if (!turned.current) {
      turned.current = true;
      return;
    }
    setHasTurned(true);
    const target = flipped
      ? backRef.current?.querySelector<HTMLElement>("h2[tabindex]")
      : frontRef.current?.querySelector<HTMLElement>("a, button");
    target?.focus({ preventScroll: true });
  }, [flipped]);

  return (
    <div className="flip" data-flipped={flipped || undefined} data-turned={hasTurned || undefined}>
      <div className="flip-inner">
        <div ref={frontRef} className="flip-face flip-front" inert={flipped}>
          {front}
        </div>
        <div ref={backRef} className="flip-face flip-back" inert={!flipped}>
          {back}
        </div>
      </div>
    </div>
  );
};
