"use client";

import type { CSSProperties, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * A piece of the phone preview that swipes to its new content when what it
 * shows changes, like the loyalty stepper moving between steps.
 *
 * It keys on the data it displays (`value`), not on a "saved" signal from the
 * form: the swipe starts when the refreshed page arrives from the server, so
 * the new content is always the saved one, and parts that a save didn't
 * change stay still. Nothing moves on the first render.
 */
export function SwapTarget({
  value,
  className,
  style,
  frameClassName,
  children,
}: {
  /** What this part shows, e.g. the banner URL; a different value swipes. */
  value: string;
  className?: string;
  style?: CSSProperties;
  /** Classes for the clipping frame around it (rounding, aspect ratio…). */
  frameClassName?: string;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div data-swap="" className={cn("relative overflow-hidden", frameClassName)}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={value}
          className={className}
          style={style}
          initial={reduceMotion ? { opacity: 0 } : { x: "60%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { x: "-60%", opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
