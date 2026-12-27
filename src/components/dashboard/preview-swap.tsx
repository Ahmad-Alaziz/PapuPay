"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Parts of the phone preview that a save or upload can change. */
export type PreviewPart = "theme" | "banner" | "identity" | "menu" | "loyalty" | "reviews" | "wifi";

import type { BrandingValues } from "@/merchant/forms";
import type { GuestOptions } from "@/merchant/guest-options";
import type { MenuItem } from "@/guest-api/types";
import type { Language } from "@/guest/catalog";
type Draft = Partial<BrandingValues & GuestOptions> & {
  menuItems?: MenuItem[];
  menuLanguage?: Language;
};
const DraftContext = createContext<{ draft: Draft; update: (next: Draft) => void }>({
  draft: {},
  update: () => {},
});
export const useGuestDraft = () => useContext(DraftContext);

interface PendingContextValue {
  pending: ReadonlySet<PreviewPart>;
  begin: (parts: PreviewPart[]) => () => void;
}

const PendingContext = createContext<PendingContextValue>({
  pending: new Set(),
  begin: () => () => {},
});

export interface PreviewProviderProps {
  children: ReactNode;
}

/**
 * Shared by a settings page's forms and its phone preview: forms say which
 * parts they're saving, and those parts of the phone show a spinner until the
 * save is done. Counts, so overlapping saves of the same part don't clear
 * each other's spinner.
 */
export const PreviewProvider = ({ children }: PreviewProviderProps) => {
  const [draft, update] = useState<Draft>({});
  const [counts, setCounts] = useState<Partial<Record<PreviewPart, number>>>({});

  const begin = useCallback((parts: PreviewPart[]) => {
    const change = (delta: number) =>
      setCounts((current) => {
        const next = { ...current };
        for (const part of parts) next[part] = Math.max(0, (next[part] ?? 0) + delta);
        return next;
      });
    change(1);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      change(-1);
    };
  }, []);

  const value = useMemo(
    () => ({
      pending: new Set(
        (Object.keys(counts) as PreviewPart[]).filter((part) => (counts[part] ?? 0) > 0),
      ),
      begin,
    }),
    [counts, begin],
  );
  return (
    <DraftContext value={{ draft, update }}>
      <PendingContext value={value}>{children}</PendingContext>
    </DraftContext>
  );
};

/**
 * Marks parts of the phone preview as updating for as long as a transition is
 * pending. Pass the transition's `pending`, and call the returned function
 * with the parts just before starting it. The spinner ends with the
 * transition, which includes the refreshed page arriving, so it hands over
 * straight to the swipe instead of leaving a gap.
 */
export const usePreviewUpdate = (pending: boolean) => {
  const { begin } = useContext(PendingContext);
  const ends = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (!pending) for (const end of ends.current.splice(0)) end();
  }, [pending]);
  useEffect(
    () => () => {
      for (const end of ends.current.splice(0)) end();
    },
    [],
  );
  return useCallback(
    (parts: PreviewPart[]) => {
      if (parts.length > 0) ends.current.push(begin(parts));
    },
    [begin],
  );
};

export interface SwapTargetProps {
  part: PreviewPart;
  /** What this part shows, e.g. the banner URL; a different value swipes. */
  value: string;
  className?: string;
  style?: CSSProperties;
  /** Classes for the clipping frame around it (rounding, aspect ratio…). */
  frameClassName?: string;
  children: ReactNode;
}

/**
 * A piece of the phone preview. While a save that touches it is in flight it
 * dims under a spinner; when what it shows changes (`value`), it swipes to the
 * new content, like the loyalty stepper moving between steps.
 *
 * The swipe keys on the data it displays, not on a "saved" signal: it starts
 * when the refreshed page arrives from the server, so the new content is
 * always the saved one, and parts a save didn't change stay still. Nothing
 * moves on the first render.
 */
export const SwapTarget = ({
  part,
  value,
  className,
  style,
  frameClassName,
  children,
}: SwapTargetProps) => {
  const reduceMotion = useReducedMotion();
  const { pending } = useContext(PendingContext);
  // While the whole screen is updating (a new theme), one spinner is enough.
  const busy = pending.has(part) && (part === "theme" || !pending.has("theme"));

  return (
    <div
      data-swap=""
      data-part={part}
      aria-busy={busy || undefined}
      className={cn("relative overflow-hidden", frameClassName)}
    >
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
      <AnimatePresence>
        {busy ? (
          <motion.div
            key="updating"
            data-updating=""
            className="absolute inset-0 z-10 grid place-items-center bg-white/55 backdrop-blur-[1.5px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <span className="grid size-7 place-items-center rounded-full bg-white shadow-sm">
              <LoaderCircle className="size-4 animate-spin text-leaf" />
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
