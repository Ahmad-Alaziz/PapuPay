"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Parts of the phone preview that a save can change. */
export type PreviewPart = "banner" | "identity" | "theme" | "menu" | "loyalty" | "reviews" | "wifi";

const PulseContext = createContext<{ pulse: (...parts: PreviewPart[]) => void; parts: PreviewPart[]; key: number }>({
  pulse: () => {},
  parts: [],
  key: 0,
});

/** Lets a settings form tell the phone preview what it just changed. */
export function PreviewPulseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ parts: PreviewPart[]; key: number }>({ parts: [], key: 0 });
  const pulse = useCallback((...parts: PreviewPart[]) => setState((current) => ({ parts, key: current.key + 1 })), []);
  return <PulseContext value={{ pulse, ...state }}>{children}</PulseContext>;
}

export function usePreviewPulse() {
  return useContext(PulseContext).pulse;
}

/**
 * A piece of the phone preview. When a save touches it, it glows and does a
 * small hop, so the merchant sees exactly what changed for guests.
 */
export function PulseTarget({
  part,
  className,
  children,
  style,
}: {
  part: PreviewPart;
  className?: string;
  children: ReactNode;
  style?: React.CSSProperties;
}) {
  const { parts, key } = useContext(PulseContext);
  const reduceMotion = useReducedMotion();
  const active = parts.includes(part);
  return (
    <motion.div
      // A new key restarts the animation on every save of this part.
      key={active ? `pulse-${key}` : "rest"}
      className={className}
      style={style}
      initial={false}
      animate={
        active
          ? {
              y: reduceMotion ? 0 : [0, -6, 0, -2, 0],
              scale: reduceMotion ? 1 : [1, 1.035, 1],
              boxShadow: [
                "0 0 0 0 rgba(255,118,47,0)",
                "0 0 0 3px rgba(255,118,47,0.85)",
                "0 0 0 3px rgba(255,118,47,0.85)",
                "0 0 0 0 rgba(255,118,47,0)",
              ],
            }
          : undefined
      }
      transition={{ duration: 1.1, ease: "easeOut", times: [0, 0.25, 0.7, 1] }}
    >
      {children}
    </motion.div>
  );
}
