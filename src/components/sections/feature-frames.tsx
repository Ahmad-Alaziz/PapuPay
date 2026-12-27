"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { BookOpen, Check, Nfc, Star } from "lucide-react";
import { IPhoneDemo } from "@/components/product/iphone-demo";
import { Card, CardContent } from "@/components/ui/card";
import { usePhaseLoop } from "@/components/motion/use-phase-loop";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

type Features = Dictionary["features"];

export interface MenuFrameProps {
  copy: Features["menu"]["mock"];
  locale: Locale;
}

export const MenuFrame = ({ copy, locale }: MenuFrameProps) => (
  <div aria-hidden className="flex items-center justify-center gap-6">
    <Card className="hidden w-56 sm:block">
      <CardContent className="grid gap-3">
        <BookOpen className="text-papaya-ink" />
        <p className="font-bold">{copy.window}</p>
        <div className="rounded-2xl bg-peach p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- same local dessert image as the guest menu */}
          <img
            alt=""
            src="/assets/sweeto/menu-bowl-cutout.webp"
            width={140}
            height={140}
            loading="lazy"
            className="mx-auto"
          />
        </div>
        <strong>
          {locale === "ar"
            ? "طبق الفراولة المقرمش"
            : locale === "pl"
              ? "Chrupiący bowl"
              : "Crunchy bowl"}
        </strong>
        <span className="text-sm">
          {locale === "ar"
            ? "فستق وفراولة وشوكولاتة داكنة"
            : locale === "pl"
              ? "Pistacja, truskawki i ciemna czekolada"
              : "Pistachio, strawberries and dark chocolate"}
        </span>
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Check size={16} />
          {copy.saved}
        </span>
      </CardContent>
    </Card>
    <div className="w-56 sm:w-60">
      <IPhoneDemo locale={locale} image="menu" />
    </div>
  </div>
);

/* ---------------- Google reviews: one tap to the review form ---------------- */

const GoogleMark = () => {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-1.99 3.01v2.5h3.23c1.88-1.73 2.98-4.28 2.98-7.35Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.23-2.5c-.9.61-2.04.97-3.39.97-2.61 0-4.83-1.76-5.62-4.12H3.04v2.58A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.38 13.93a6.06 6.06 0 0 1 0-3.86V7.49H3.04a10 10 0 0 0 0 9.02l3.34-2.58Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.95c1.47 0 2.79.51 3.82 1.51l2.86-2.87A9.58 9.58 0 0 0 12 2a10 10 0 0 0-8.96 5.49l3.34 2.58C7.17 7.71 9.39 5.95 12 5.95Z"
      />
    </svg>
  );
};

export interface ReviewsFrameProps {
  copy: Features["reviews"]["mock"];
  locale: Locale;
}

export const ReviewsFrame = ({ copy, locale }: ReviewsFrameProps) => {
  // The stars preview a review after the guest opens Google.
  const { ref, phase } = usePhaseLoop<HTMLDivElement>([1400, 700, 380, 260, 260, 260, 600, 2600]);
  const open = phase >= 2;
  const stars = phase >= 2 ? Math.min(phase - 1, 5) : 0;
  const posted = phase === 7;

  return (
    <div ref={ref} aria-hidden="true" className="relative w-full max-w-md">
      <div className="mx-auto w-56 sm:w-60">
        <IPhoneDemo locale={locale} image="home" />
      </div>
      <AnimatePresence>
        {open ? (
          <m.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="absolute inset-x-0 bottom-4 mx-auto w-64 sm:right-0 sm:left-auto sm:-mr-2"
          >
            <Card className="shadow-[0_30px_60px_-24px_rgb(23_61_43/0.55)]">
              <CardContent>
                <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <GoogleMark />
                  Google
                </span>
                <p className="mt-3 font-heading text-base font-bold text-leaf">Sweeto</p>
                <p className="text-sm text-muted-foreground">{copy.question}</p>
                <span className="mt-3 flex gap-1">
                  {Array.from({ length: 5 }, (_, index) => (
                    <m.span
                      key={index}
                      animate={index < stars ? { scale: [1, 1.3, 1] } : { scale: 1 }}
                      transition={{ duration: 0.25 }}
                    >
                      <Star
                        className={cn(
                          "size-7 transition-colors duration-200",
                          index < stars ? "fill-[#fbbc05] text-[#fbbc05]" : "text-leaf/20",
                        )}
                      />
                    </m.span>
                  ))}
                </span>
                <span
                  className={cn(
                    "mt-4 flex h-9 items-center justify-center gap-2 rounded-full text-sm font-bold transition-colors duration-300",
                    posted ? "bg-lime text-leaf" : "bg-[#1a73e8] text-white",
                  )}
                >
                  {posted ? (
                    <>
                      <Check className="size-4" strokeWidth={3} />
                      {copy.thanks}
                    </>
                  ) : (
                    copy.button
                  )}
                </span>
              </CardContent>
            </Card>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

/* ---------------- Loyalty: open the card for staff to scan ---------------- */

export interface LoyaltyFrameProps {
  copy: Features["loyalty"]["mock"];
  locale: Locale;
}

export const LoyaltyFrame = ({ copy, locale }: LoyaltyFrameProps) => (
  <div aria-hidden className="relative w-56 sm:w-64">
    <IPhoneDemo locale={locale} image="card" />
    <span className="absolute -bottom-4 -left-4 flex items-center gap-2 rounded-full bg-leaf px-5 py-3 text-sm font-bold text-cream shadow-lg sm:-left-12">
      <Nfc size={20} />
      {copy.tap}
    </span>
  </div>
);
