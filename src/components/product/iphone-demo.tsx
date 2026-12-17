"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";
import type { DashboardLocale } from "@/merchant/i18n/config";

interface IPhoneProps {
  locale: Locale;
  image?: "menu" | "card" | "home";
  label?: string;
  className?: string;
}

export const IPhoneDemo = ({ locale, image, label, className }: IPhoneProps) => {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [manual, setManual] = useState(false);
  const base = "/assets/ios/" + locale;
  useEffect(() => {
    const player = video.current;
    if (!player || manual) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const sync = () => {
      if (!visible || motion.matches || document.hidden) player.pause();
      else void player.play().catch(() => {});
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.2 },
    );
    observer.observe(player);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [manual, locale, image]);
  const control =
    locale === "ar"
      ? playing
        ? "إيقاف العرض مؤقتًا"
        : "تشغيل العرض"
      : locale === "pl"
        ? playing
          ? "Wstrzymaj pokaz"
          : "Odtwórz pokaz"
        : playing
          ? "Pause demo"
          : "Play demo";
  return (
    <div
      className={cn(
        "relative rounded-[15%/7%] bg-[#141815] p-[2.4%] shadow-[0_32px_54px_-22px_#102e2470,inset_0_0_0_2px_#595d59,inset_0_0_0_4px_#282927]",
        className,
      )}
      style={{ padding: "2.4%" }}
    >
      <div className="relative aspect-[660/1434] overflow-hidden rounded-[12%/5.6%] bg-leaf">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- captured iPhone screen, rendered at the recording’s dimensions
          <img
            className="block h-full w-full"
            width={660}
            height={1434}
            src={base + (image === "home" ? "" : "-" + image) + ".jpg"}
            loading="lazy"
            alt={label ?? ""}
          />
        ) : (
          <video
            key={locale}
            className="block h-full w-full"
            ref={video}
            muted
            playsInline
            loop
            preload="none"
            aria-label={label}
            poster={base + ".jpg"}
            src={base + ".mp4"}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        )}
      </div>
      {!image && (
        <button
          type="button"
          className="absolute -right-4 bottom-8 grid size-11 place-items-center rounded-full border border-leaf/10 bg-white text-leaf shadow-md transition-transform hover:scale-105 focus-visible:outline-2"
          aria-label={control}
          onClick={() => {
            const player = video.current;
            if (!player) return;
            setManual(true);
            if (player.paused) void player.play().catch(() => {});
            else player.pause();
          }}
        >
          {playing ? (
            <Pause size={17} fill="currentColor" />
          ) : (
            <Play size={17} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  );
};

export const PreviewMode = ({
  language,
  children,
}: {
  language: DashboardLocale;
  children: ReactNode;
}) => {
  const [movie, setMovie] = useState(false);
  const label = {
    pl: "Twój lokal",
    ar: "مكانك",
    en: "Your venue",
    uk: "Ваш заклад",
    ru: "Ваше заведение",
  }[language];
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 rounded-full bg-muted p-1 text-xs font-semibold">
        {[label, language === "ar" ? "عرض آيفون" : "iPhone demo"].map((item, i) => (
          <button
            type="button"
            key={item}
            aria-pressed={movie === Boolean(i)}
            onClick={() => setMovie(Boolean(i))}
            className="rounded-full py-2 aria-pressed:bg-white aria-pressed:shadow-sm"
          >
            {item}
          </button>
        ))}
      </div>
      {movie ? (
        <IPhoneDemo
          label="Sweeto · PapuPay"
          locale={language === "pl" || language === "ar" ? language : "en"}
        />
      ) : (
        children
      )}
    </div>
  );
};
