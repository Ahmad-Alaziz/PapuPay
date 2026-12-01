"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface FlipCardProps {
  flipped: boolean;
  front: ReactNode;
  back: ReactNode;
}

/**
 * A card that turns over in 3D. The faces can differ in height; the card grows
 * or shrinks to the side that's showing. Focus follows the turn.
 */
export const FlipCard = ({ flipped, front, back }: FlipCardProps) => {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<{ front: number; back: number } | null>(null);
  const turned = useRef(false);
  // Set after the first turn, so the lift doesn't play when the page loads.
  const [hasTurned, setHasTurned] = useState(false);

  useLayoutEffect(() => {
    const measure = () => {
      const f = frontRef.current?.offsetHeight ?? 0;
      const b = backRef.current?.offsetHeight ?? 0;
      setHeights((current) =>
        current?.front === f && current.back === b ? current : { front: f, back: b },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (frontRef.current) observer.observe(frontRef.current);
    if (backRef.current) observer.observe(backRef.current);
    return () => observer.disconnect();
  }, []);

  // After a turn (not on first render), move focus to the side now showing.
  useEffect(() => {
    if (!turned.current) {
      turned.current = true;
      return;
    }
    setHasTurned(true);
    const face = flipped ? backRef.current : frontRef.current;
    const target = flipped
      ? face?.querySelector<HTMLElement>("h2[tabindex]")
      : face?.querySelector<HTMLElement>("a, button");
    target?.focus({ preventScroll: true });
  }, [flipped]);

  return (
    <div
      className="flip"
      data-flipped={flipped || undefined}
      data-turned={hasTurned || undefined}
      style={heights ? { height: flipped ? heights.back : heights.front } : undefined}
    >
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
