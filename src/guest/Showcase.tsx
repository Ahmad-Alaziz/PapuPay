"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, Coffee, Star } from "papu-guest-icons";
import { PapupayLogo } from "@/components/brand/papupay-logo";
import { GuestHome, guestAppearance } from "./GuestHome";
import { DessertCatalog } from "./DessertCatalog";
import { feedbackCopy } from "./Feedback";
import { copy } from "./copy";
import { isGuestLanguage, type Language } from "./catalog";
import { showcaseCopy, showcaseVenue as venue } from "./showcase-data";
import "./destination-nav.css";
import "./showcase.css";

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
const getView = () => {
  const view = location.hash.slice(1);
  return ["menu", "card", "reviews", "feedback"].includes(view) ? view : "";
};
const deviceLanguage = (): Language => {
  const choice = new URLSearchParams(location.search).get("lang");
  if (isGuestLanguage(choice)) return choice;
  return (
    (navigator.languages ?? [navigator.language])
      .map((tag) => tag.split("-")[0].toLowerCase())
      .find(isGuestLanguage) ?? "pl"
  );
};
const serverLanguage = () => "pl" as const;

const DemoSheet = ({
  language,
  close,
  children,
}: {
  language: Language;
  close: () => void;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Café Papaya · Demo"
      className="sweeto-dialog guest-destination"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <header className="guest-destination-nav">
        <button
          type="button"
          className="guest-destination-back"
          aria-label={copy[language].back}
          onClick={close}
        >
          <ArrowLeft size={20} aria-hidden />
        </button>
        <strong>Café Papaya</strong>
        <span className="demo-badge">{showcaseCopy(language).demo}</span>
      </header>
      {children}
    </dialog>
  );
};

const DemoFeedback = ({ language }: { language: Language }) => {
  const t = feedbackCopy(language);
  const [submitted, setSubmitted] = useState(false);
  return (
    <section className="sweeto-detail">
      <h2>{t.title}</h2>
      <p>{showcaseCopy(language).notice}</p>
      {submitted ? (
        <p role="status">{t.thanks}</p>
      ) : (
        <form
          className="demo-note"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(true);
          }}
        >
          <textarea
            required
            rows={4}
            maxLength={1000}
            aria-label={t.placeholder}
            placeholder={t.placeholder}
          />
          <button type="submit" className="sweeto-button">
            {t.send}
          </button>
        </form>
      )}
    </section>
  );
};

/** A sealed, in-memory tour. No venue requests, checkout codes, or live review links. */
export const Showcase = () => {
  const view = useSyncExternalStore(subscribe, getView, () => "");
  const device = useSyncExternalStore(subscribe, deviceLanguage, serverLanguage);
  const [selected, setSelected] = useState<Language>();
  const language = selected ?? device;
  const [stamps, setStamps] = useState(7);
  const [rating, setRating] = useState(0);
  const fromHome = useRef(false);
  const t = showcaseCopy(language);
  const guest = copy[language];
  const contactLocale = language === "ru" || language === "uk" ? "pl" : language;
  const contact = `/${contactLocale}#contact`;
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
  const close = () => {
    if (fromHome.current) history.back();
    else location.replace("#");
  };
  return (
    <div className="papu-guest-viewport demo-viewport">
      <div
        className="sweeto-guest"
        data-venue="showcase"
        data-home-layout="tickets"
        style={guestAppearance(venue.theme)}
      >
        <div className="demo-strip">
          <span>
            <PapupayLogo size={23} inverted /> <span className="demo-badge">{t.demo}</span>
          </span>
          <a href={contact}>
            {t.contact}
            <ArrowUpRight size={17} aria-hidden />
          </a>
        </div>
        <GuestHome
          venue={venue}
          language={language}
          balance={{ stamps, goal: 8, rewardAvailable: stamps === 8 }}
          path={(next) => (next === "home" ? "#" : "#" + next)}
          onRoute={() => {
            fromHome.current = true;
          }}
          previewReviews
          onLanguageChange={setSelected}
        />
        {view && (
          <DemoSheet close={close} language={language}>
            {view === "menu" && (
              <DessertCatalog items={venue.menuItems ?? []} language={language} />
            )}
            {view === "feedback" && <DemoFeedback language={language} />}
            {view === "card" && (
              <section className="sweeto-detail">
                <Coffee size={32} aria-hidden />
                <h2>{t.reward}</h2>
                <p>{guest.joinText}</p>
                <div className="demo-card">
                  <strong role="status">
                    {stamps === 8
                      ? guest.reward
                      : stamps === 0
                        ? t.redeemed
                        : `${stamps} ${guest.from} 8 ${guest.progress}`}
                  </strong>
                  <span className="venue-progress" aria-hidden>
                    {Array.from({ length: 8 }, (_, index) => (
                      <span key={index} data-earned={index < stamps || undefined}>
                        {index === 7 ? (
                          <Coffee size={16} />
                        ) : index < stamps ? (
                          <PapupayLogo variant="mark" size={18} />
                        ) : null}
                      </span>
                    ))}
                  </span>
                </div>
                <button
                  type="button"
                  className="sweeto-button"
                  onClick={() => setStamps(stamps === 7 ? 8 : stamps === 8 ? 0 : 7)}
                >
                  {stamps === 7 ? t.stamp : stamps === 8 ? t.redeem : t.restart}
                </button>
              </section>
            )}
            {view === "reviews" && (
              <section className="sweeto-detail">
                <h2>{guest.review}</h2>
                <p>{t.review}</p>
                <div className="demo-rating">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={`${value} / 5`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(value)}
                    >
                      <Star
                        aria-hidden
                        size={31}
                        fill={rating >= value ? "var(--accent)" : "none"}
                      />
                    </button>
                  ))}
                </div>
                <p role="status">
                  {rating > 0 && feedbackCopy(language).thanks + " "}
                  {t.notice}
                </p>
              </section>
            )}
            {view !== "menu" && (
              <a className="demo-contact" href={contact}>
                {t.contact} · {t.trial} <ArrowUpRight size={16} aria-hidden />
              </a>
            )}
          </DemoSheet>
        )}
      </div>
    </div>
  );
};
