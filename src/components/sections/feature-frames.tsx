"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { BookOpen, Check, Nfc, Star, X } from "lucide-react";
import { DemoHome } from "@/components/product/demo-home";
import { ProductPhone } from "@/components/product/product-phone";
import { demoCards, demoTheme } from "@/components/product/demo-venue";
import { Card, CardContent } from "@/components/ui/card";
import { usePhaseLoop } from "@/components/motion/use-phase-loop";
import { LoyaltyCardFace } from "@/guest/home/LoyaltyCardFace";
import { homeCopy } from "@/guest/home/copy";
import { venueThemeStyle } from "@/guest/home/theme";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

// The product doing each job, as the features section shows it. The phones show
// the guest screens themselves (VenueHome, LoyaltyCardFace) with made-up data.

type Features = Dictionary["features"];

/* ---------------- Digital menu: change a price, every table sees it ---------------- */

interface MenuScreenProps {
  copy: Features["menu"]["mock"];
  locale: Locale;
  saved: boolean;
}

/** The guest's menu screen: the venue's menu page under its header. */
const MenuScreen = ({ copy, locale, saved }: MenuScreenProps) => {
  return (
    <div
      className="flex h-full flex-col pt-11 text-(--vh-ink)"
      style={{ ...venueThemeStyle(demoTheme), background: demoTheme.surface }}
    >
      <header className="flex items-center gap-3 border-b border-(--vh-ink)/10 bg-(--vh-paper) px-5 py-4">
        <span className="grid size-11 place-items-center rounded-full bg-(--vh-accent)">
          <BookOpen size={22} strokeWidth={1.7} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold tracking-[0.09em] text-(--vh-muted) uppercase">
            Café Papaya
          </span>
          <span className="block text-[30px] leading-none">{homeCopy[locale].menuTitle}</span>
        </span>
        <span className="grid size-10 place-items-center rounded-full bg-(--vh-surface)">
          <X size={20} />
        </span>
      </header>
      <div className="flex-1 overflow-hidden p-4">
        <div className="rounded-md bg-white px-7 py-8 shadow-[0_8px_24px_-12px_rgb(23_61_43/0.35)]">
          <p className="text-center font-serif text-[13px] tracking-[0.3em] text-(--vh-muted) uppercase">
            Café Papaya
          </p>
          <p className="mt-6 font-serif text-[26px] italic">{copy.section}</p>
          <ul className="mt-3 space-y-1">
            {copy.items.map((item, index) => {
              const changed = index === 0 && saved;
              return (
                <li
                  key={item.name}
                  className={cn(
                    "-mx-2 flex items-baseline gap-2 rounded-md px-2 py-1.5 font-serif text-[17px] transition-colors duration-700",
                    changed && "bg-(--vh-accent)/20",
                  )}
                >
                  <span>{item.name}</span>
                  <span className="mb-1 flex-1 border-b-2 border-dotted border-(--vh-ink)/25" />
                  <span className="tabular-nums">
                    {changed ? copy.editing : item.price} {copy.currency}
                  </span>
                </li>
              );
            })}
          </ul>
          {/* The rest of the page */}
          <div className="mt-8 space-y-3" aria-hidden="true">
            <span className="block h-5 w-1/3 rounded bg-(--vh-ink)/10" />
            {[86, 72, 80, 64].map((width) => (
              <span
                key={width}
                className="block h-3 rounded bg-(--vh-ink)/7"
                style={{ width: `${width}%` }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface MenuFrameProps {
  copy: Features["menu"]["mock"];
  locale: Locale;
}

export const MenuFrame = ({ copy, locale }: MenuFrameProps) => {
  // 0: idle · 1: editing a price in the dashboard · 2: saved, live on the phone
  const { ref, phase } = usePhaseLoop<HTMLDivElement>([1400, 1600, 2800]);
  const saved = phase === 2;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="flex w-full max-w-2xl flex-col items-center sm:flex-row sm:items-center sm:gap-8"
    >
      <Card className="relative z-10 order-2 -mt-24 pt-0 w-full max-w-xs shadow-[0_30px_60px_-30px_rgb(23_61_43/0.5)] sm:order-1 sm:mt-0 sm:max-w-none sm:flex-1">
        <div className="flex items-center gap-1.5 border-b bg-cream px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-papaya" />
          <span className="size-2.5 rounded-full bg-lime" />
          <span className="size-2.5 rounded-full bg-leaf/30" />
          <span className="ml-3 text-xs font-bold text-leaf">{copy.window}</span>
        </div>
        <CardContent>
          <p className="font-heading text-sm font-bold text-leaf">{copy.section}</p>
          <ul className="mt-3 space-y-2">
            {copy.items.map((item, index) => {
              const editing = index === 0 && phase === 1;
              const price = index === 0 && phase >= 1 ? copy.editing : item.price;
              return (
                <li
                  key={item.name}
                  className="flex items-center gap-3 rounded-lg bg-cream/70 px-3 py-2"
                >
                  <span className="flex-1 text-sm font-semibold text-leaf">{item.name}</span>
                  <span
                    className={cn(
                      "flex min-w-20 items-center justify-end gap-1 rounded-md border bg-white px-2 py-1 text-sm font-bold text-leaf tabular-nums transition-[box-shadow,border-color] duration-300",
                      editing
                        ? "border-papaya shadow-[0_0_0_3px_rgb(255_118_47/0.25)]"
                        : "border-border",
                    )}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <m.span
                        key={price}
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                      >
                        {price}
                      </m.span>
                    </AnimatePresence>
                    {editing ? <span className="h-4 w-px animate-pulse bg-papaya" /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 h-7">
            <AnimatePresence>
              {saved ? (
                <m.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-2 rounded-full bg-lime px-3 py-1.5 text-xs font-bold text-leaf"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                  {copy.saved}
                </m.p>
              ) : null}
            </AnimatePresence>
          </div>
        </CardContent>
      </Card>

      <ProductPhone
        background={demoTheme.surface}
        statusInk={demoTheme.ink}
        className="order-1 w-56 shrink-0 sm:order-2 sm:w-60"
      >
        <MenuScreen copy={copy} locale={locale} saved={saved} />
      </ProductPhone>
    </div>
  );
};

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
  // 0: home · 1: the review tile is tapped · 2–6: stars fill on Google · 7: posted
  const { ref, phase } = usePhaseLoop<HTMLDivElement>([1400, 700, 380, 260, 260, 260, 600, 2600]);
  const open = phase >= 2;
  const stars = phase >= 2 ? Math.min(phase - 1, 5) : 0;
  const posted = phase === 7;

  return (
    <div ref={ref} aria-hidden="true" className="relative w-full max-w-md">
      <DemoHome
        locale={locale}
        pressed={phase === 1 ? "reviews" : undefined}
        className="mx-auto w-56 sm:w-60"
      />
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
                <p className="mt-3 font-heading text-base font-bold text-leaf">Café Papaya</p>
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

/* ---------------- Loyalty: tap the tag, the stamp lands ---------------- */

export interface LoyaltyFrameProps {
  copy: Features["loyalty"]["mock"];
  locale: Locale;
}

export const LoyaltyFrame = ({ copy, locale }: LoyaltyFrameProps) => {
  // 0: idle · 1: the phone taps the tag · 2: the stamp lands
  const { ref, phase } = usePhaseLoop<HTMLDivElement>([1400, 900, 3000]);
  const cards = demoCards(locale);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="flex w-full max-w-xl flex-col items-center gap-10 sm:flex-row sm:gap-10"
    >
      {/* The NFC tag on the counter */}
      <div className="relative grid size-28 shrink-0 place-items-center">
        <AnimatePresence>
          {phase === 1
            ? [0, 0.25].map((delay) => (
                <m.span
                  key={delay}
                  className="absolute inset-0 rounded-full border-2 border-cream"
                  initial={{ scale: 0.7, opacity: 0.9 }}
                  animate={{ scale: 1.7, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, delay, ease: "easeOut" }}
                />
              ))
            : null}
        </AnimatePresence>
        <span className="relative grid size-full place-items-center rounded-full border-[5px] border-cream bg-leaf text-lime shadow-lg">
          <Nfc className="size-10" />
        </span>
        <span className="absolute -bottom-8 text-xs font-bold whitespace-nowrap text-leaf">
          {copy.tap}
        </span>
      </div>

      {/* The guest's cards, one per venue, in each venue's colours */}
      <m.div
        animate={{ x: phase === 1 ? -8 : 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-[22rem] flex-1"
      >
        <p className="mb-3 font-heading text-lg font-bold text-leaf">{copy.title}</p>
        <div className="flex flex-col [&>*+*]:-mt-[5.75rem]">
          {cards.map((card, index) => {
            const front = index === cards.length - 1;
            const stamps = front && phase === 2 ? card.stamps + 1 : card.stamps;
            return (
              <div
                key={card.venueName}
                className="relative rounded-[22px]"
                style={{ ...venueThemeStyle(card.theme), zIndex: index }}
              >
                <LoyaltyCardFace
                  language={locale}
                  venueName={card.venueName}
                  logoUrl={card.logoUrl}
                  programName={card.programName}
                  reward={card.reward}
                  goal={card.goal}
                  stamps={stamps}
                  freshKey={front && phase === 2 ? "tap" : undefined}
                />
              </div>
            );
          })}
        </div>
      </m.div>
    </div>
  );
};
