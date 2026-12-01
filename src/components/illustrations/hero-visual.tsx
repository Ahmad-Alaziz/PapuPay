"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Nfc, Stamp } from "lucide-react";
import { DemoHome } from "@/components/product/demo-home";
import { QrPattern } from "@/components/illustrations/qr-pattern";
import { Card, CardContent } from "@/components/ui/card";
import { usePhaseLoop } from "@/components/motion/use-phase-loop";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

const ease = [0.22, 1, 0.36, 1] as const;

export interface HeroVisualProps {
  copy: Dictionary["mockup"];
  locale: Locale;
}

export const HeroVisual = ({ copy, locale }: HeroVisualProps) => {
  // 0: five stamps · 1: the phone moves to the sticker · 2: it taps · 3: the sixth lands
  const { ref, phase } = usePhaseLoop<HTMLDivElement>([2200, 900, 700, 3600]);
  const reaching = phase === 1 || phase === 2;
  const stamped = phase === 3;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={copy.label}
      className="relative mx-auto w-full max-w-[26rem] pt-6 pb-10 sm:pt-10"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 bottom-0 overflow-hidden rounded-[2.5rem] bg-peach"
      >
        <div className="absolute -top-24 -left-24 size-72 rounded-full bg-papaya/25" />
        <div className="absolute -right-20 -bottom-20 size-64 rounded-full bg-lime/70" />
      </div>

      <m.div
        initial={{ opacity: 0, y: 40 }}
        animate={
          reaching
            ? { opacity: 1, x: -44, y: -18, rotate: -14, scale: 0.94 }
            : { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }
        }
        transition={
          reaching
            ? { type: "spring", stiffness: 120, damping: 18 }
            : { duration: 0.9, ease, delay: phase === 0 ? 0.15 : 0 }
        }
        className="relative z-10 mx-auto w-[15.5rem] sm:w-[17.5rem]"
      >
        <DemoHome
          locale={locale}
          stamps={stamped ? 6 : 5}
          freshKey={stamped ? "sixth" : undefined}
        />
      </m.div>

      {/* Above the phone, so its top edge never covers the message. */}
      <div aria-hidden="true" className="absolute top-2 -right-1 z-20 w-60 sm:top-8 sm:-right-10">
        <AnimatePresence>
          {stamped ? (
            <m.div
              initial={{ opacity: 0, y: -16, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
            >
              <Card size="sm" className="shadow-[0_20px_40px_-20px_rgb(23_61_43/0.55)]">
                <CardContent className="flex items-start gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-lime text-leaf">
                    <Stamp className="size-4.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] leading-tight font-bold text-leaf">
                      {copy.notificationTitle}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {copy.notificationBody}
                    </span>
                  </span>
                </CardContent>
              </Card>
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Table sticker: QR for the menu, NFC for loyalty */}
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
        animate={{ opacity: 1, scale: phase === 2 ? 1.08 : 1, rotate: -8 }}
        transition={{ type: "spring", stiffness: 200, damping: 16 }}
        className="absolute top-24 -left-2 sm:top-28 sm:-left-16"
      >
        <AnimatePresence>
          {phase === 2
            ? [0, 0.22].map((delay) => (
                <m.span
                  key={delay}
                  className="absolute inset-0 rounded-full border-2 border-papaya"
                  initial={{ scale: 0.8, opacity: 0.9 }}
                  animate={{ scale: 1.7, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.8, delay, ease: "easeOut" }}
                />
              ))
            : null}
        </AnimatePresence>
        <div className="grid size-32 place-items-center rounded-full border-[5px] border-cream bg-leaf p-3.5 text-center text-cream shadow-xl sm:size-36">
          <span className="font-heading text-[12px] font-extrabold tracking-tight">
            papu<span className="text-papaya">pay</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="block w-11 rounded-[3px] bg-cream p-1">
              <QrPattern className="w-full" />
            </span>
            <Nfc className="size-7 text-lime" />
          </span>
          <span className="text-[9px] leading-tight font-semibold text-cream/85">
            {copy.sticker}
          </span>
        </div>
      </m.div>
    </div>
  );
};
