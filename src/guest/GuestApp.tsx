import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "papu-guest-motion/react";
import { ArrowLeft, ArrowUpRight, X } from "papu-guest-icons";
import {
  GuestHome,
  VenueLanguage,
  VenueMark,
  guestAppearance,
  sweetoLogo,
  type GuestHomeBalance,
} from "./GuestHome";
import { isGuestLanguage, type Language } from "./catalog";
import { copy } from "./copy";
import { guestRequest, type LoyaltyCard, type VenueStatus } from "./api";
import { Loyalty } from "./Loyalty";
import { MenuReader } from "./MenuReader";
import { parseRecoveryLink } from "./recovery-link";
import { RestoreCard } from "./RestoreCard";
import { guestPath, guestRoute, venueId, type View } from "./route";
import { VenueContext } from "./VenueContext";
import { Wallet } from "./Wallet";
import { Feedback, feedbackCopy } from "./Feedback";
import { Wifi } from "./Wifi";
import "./destination-nav.css";

const ease = [0.22, 1, 0.36, 1] as const;
const initialLanguage = (): Language => {
  const requested = new URLSearchParams(location.search).get("lang");
  if (isGuestLanguage(requested)) return requested;
  try {
    const saved = localStorage.getItem("papupay-language");
    if (isGuestLanguage(saved)) return saved;
  } catch {
    /* Optional storage. */
  }
  return navigator.language?.split("-")[0] === "ar" ? "ar" : "pl";
};
const reviewClick = (apiBase: string) => {
  void fetch(`${apiBase}/venue/review-click`, {
    method: "POST",
    keepalive: true,
  }).catch(() => {});
};

interface SheetProps {
  children: ReactNode;
  onClose: () => void;
  label: string;
  closeLabel: string;
  view: View;
  returnsToSheet?: boolean;
  navigation?: ReactNode;
  onArrow?: (direction: number) => void;
}

const Sheet = ({
  children,
  onClose,
  label,
  closeLabel,
  view,
  returnsToSheet = false,
  navigation,
  onArrow,
}: SheetProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const dialog = ref.current;
    const old = document.body.style.overflow;
    const trigger = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = old;
      if (trigger && trigger !== document.body && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      } else if (guestRoute(location.pathname).view === "home") {
        const homeAction = document.querySelector<HTMLElement>(
          `.venue-actions [data-destination="${view}"]`,
        );
        (
          homeAction ??
          document.querySelector<HTMLElement>('.venue-action[data-destination="menu"]')
        )?.focus({ preventScroll: true });
      }
    };
  }, [view]);
  return (
    <motion.dialog
      ref={ref}
      className={`sweeto-dialog ${view === "menu" ? "sweeto-dialog-wide" : ""}${navigation ? " guest-destination" : ""}`}
      data-view={view}
      aria-label={label}
      onKeyDown={(event) => {
        if (onArrow && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
          event.preventDefault();
          onArrow(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      initial={{ opacity: 0, y: reduced ? 0 : 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduced ? 0 : 16 }}
      transition={{ duration: 0.3, ease }}
    >
      {navigation ?? (
        <button className="sweeto-close" type="button" aria-label={closeLabel} onClick={onClose}>
          {returnsToSheet ? <ArrowLeft size={20} /> : <X size={20} />}
        </button>
      )}
      {children}
    </motion.dialog>
  );
};

const GoogleMark = () => {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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

export const GuestApp = () => {
  const [language, setLanguage] = useState(initialLanguage);
  const [view, setView] = useState<View>(() => guestRoute(location.pathname).view);
  const [restoreLink, setRestoreLink] = useState(() =>
    parseRecoveryLink(location.pathname, location.hash),
  );
  useLayoutEffect(() => {
    const resolveLocation = (initial = false) => {
      const { pathname, hash, search } = location;
      const route = guestRoute(pathname);
      const link = parseRecoveryLink(pathname, hash);
      if (route.view === "restore" && hash)
        history.replaceState(history.state, "", pathname + search);
      // Strict Mode may repeat this effect after the bearer fragment was removed.
      if (!initial || hash || route.view !== "restore") setRestoreLink(link);
      setView(route.view);
    };
    const sync = () => {
      setLanguage(initialLanguage());
      resolveLocation();
    };
    resolveLocation(true);
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const id = venueId(location.pathname);
  const apiBase = id ? `/api/v/${id}` : null;
  // Everything about the venue comes from the merchant dashboard, via the guest API.
  const [venue, setVenue] = useState<VenueStatus | null>(null);
  const [venueError, setVenueError] = useState(false);
  const [balance, setBalance] = useState<GuestHomeBalance | null>(null);
  const t = copy[language];
  const venueName = venue?.name ?? "";
  const titles: Record<View, string> = {
    home: venueName,
    menu: t.menuTitle,
    card: t.card,
    feedback: feedbackCopy(language).title,
    wifi: t.homeWifi,
    reviews: t.review,
    missing: t.missing,
    restore: t.card,
    wallet: t.walletTitle,
  };
  const screenTitle = titles[view];
  const isSweeto = id === "sweeto";
  const defaultSweetoLogo =
    isSweeto && venue?.logoUrl === sweetoLogo && venue.name.toLowerCase() === "sweeto";
  const parentView: View | undefined = history.state?.papupayParentView;
  const path = (next: Exclude<View, "missing">) => {
    const base = id ? guestPath(next, id) : location.pathname;
    const params = new URLSearchParams();
    if (new URLSearchParams(location.search).has("lang")) params.set("lang", language);
    const query = params.toString();
    return query ? `${base}?${query}` : base;
  };
  useEffect(() => {
    // No venue in the address: the render shows the "venue not found" screen.
    if (!apiBase) return;
    const controller = new AbortController();
    void guestRequest<VenueStatus>(`${apiBase}/venue`, { signal: controller.signal })
      .then(setVenue)
      .catch(() => {
        if (!controller.signal.aborted) setVenueError(true);
      });
    return () => controller.abort();
  }, [apiBase]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.title = view === "home" ? venueName : `${screenTitle} · ${venueName}`;
    try {
      localStorage.setItem("papupay-language", language);
    } catch {
      /* Optional storage. */
    }
  }, [language, screenTitle, venueName, view]);
  useEffect(() => {
    if (view !== "home" || !apiBase || !venue || venue.features?.loyalty === false) return;
    const controller = new AbortController();
    void guestRequest<{ card: LoyaltyCard | null }>(`${apiBase}/loyalty/card`, {
      signal: controller.signal,
    })
      .then(({ card }) => {
        if (controller.signal.aborted) return;
        setBalance(
          card
            ? { stamps: card.stamps, goal: card.goal, rewardAvailable: card.rewardAvailable }
            : null,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setBalance(null);
      });
    return () => controller.abort();
  }, [apiBase, view, venue]);
  const closing = useRef(false);
  useEffect(() => {
    closing.current = false;
  }, [view]);
  const closeSheet = () => {
    if (closing.current) return;
    closing.current = true;
    if (history.state?.papupaySheet) history.back();
    else {
      history.replaceState({}, "", path("home"));
      setRestoreLink(null);
      setView("home");
    }
  };
  const navigate = (next: Exclude<View, "missing">) => {
    if (next === "home" && view !== "home") {
      closeSheet();
      return;
    }
    if (next === view) return;
    if (history.state?.papupaySheet && next === parentView) {
      closeSheet();
      return;
    }
    setRestoreLink(null);
    history.pushState({ papupaySheet: true, papupayParentView: view }, "", path(next));
    setView(next);
  };
  const enterRecoveredCard = () => {
    history.replaceState(history.state, "", path("card"));
    setRestoreLink(null);
    setView("card");
  };
  const changeLanguage = (next: Language) => {
    setLanguage(next);
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", next);
      history.replaceState(history.state, "", url);
    }
  };
  const route = (event: MouseEvent<HTMLAnchorElement>, next: Exclude<View, "missing">) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    navigate(next);
  };
  if (!id || !apiBase || !venue || venueError)
    return (
      <main className="sweeto-venue-status">
        <h1>{venueError || !id ? t.missing : t.openingVenue}</h1>
        <p>{venueError || !id ? t.missingText : ""}</p>
        {venueError && (
          <button className="sweeto-button" onClick={() => location.reload()}>
            {t.retry}
          </button>
        )}
      </main>
    );
  const reviewUrl = venue.reviewUrl;
  const blocked =
    (view === "wifi" && (venue.features?.wifi === false || (!venue.wifi && !venue.wifiUrl))) ||
    (view === "feedback" && !venue.features?.feedback) ||
    (view === "reviews" && (!reviewUrl || venue.features?.reviews === false)) ||
    (view === "menu" && venue.features?.menu === false) ||
    (["card", "wallet", "restore"].includes(view) && venue.features?.loyalty === false);
  return (
    <VenueContext.Provider value={{ venue, apiBase, navigate }}>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease }}>
        <div className="papu-guest-viewport">
          <div
            className="sweeto-guest"
            data-venue={id}
            data-home-layout="tickets"
            style={guestAppearance(venue.theme)}
          >
            <GuestHome
              venue={venue}
              language={language}
              balance={balance}
              path={path}
              onRoute={route}
              onReview={() => reviewClick(apiBase)}
              onLanguageChange={changeLanguage}
              welcome={view === "home"}
            />
            <AnimatePresence mode="wait">
              {view !== "home" && !blocked && (
                <Sheet
                  key={view === "restore" ? "card" : view}
                  navigation={
                    ["menu", "card", "feedback", "wifi", "reviews", "restore"].includes(view) ? (
                      <header className="guest-destination-nav">
                        <button
                          type="button"
                          className="guest-destination-back"
                          aria-label={t.returnToPrevious}
                          onClick={closeSheet}
                        >
                          <ArrowLeft size={19} aria-hidden="true" />
                        </button>
                        {defaultSweetoLogo ? (
                          <span
                            className="guest-destination-venue"
                            role="img"
                            aria-label={venue.name}
                          />
                        ) : (
                          <span className="guest-destination-venue guest-destination-custom-venue">
                            <VenueMark venue={venue} />
                          </span>
                        )}
                        <VenueLanguage language={language} onChange={changeLanguage} />
                      </header>
                    ) : undefined
                  }
                  label={screenTitle}
                  closeLabel={parentView && parentView !== "home" ? t.returnToPrevious : t.close}
                  onClose={closeSheet}
                  view={view === "restore" ? "card" : view}
                  returnsToSheet={Boolean(parentView && parentView !== "home")}
                >
                  {(view === "card" || view === "restore") &&
                    (view === "restore" ? (
                      <RestoreCard
                        key={restoreLink?.token ?? "invalid"}
                        language={language}
                        token={restoreLink?.token ?? ""}
                        onRestored={enterRecoveredCard}
                      />
                    ) : (
                      <Loyalty language={language} />
                    ))}
                  {view === "feedback" && <Feedback language={language} />}
                  {view === "wifi" &&
                    (venue.wifiUrl ? (
                      <a className="sweeto-button" href={venue.wifiUrl}>
                        {t.homeWifi}
                      </a>
                    ) : (
                      <Wifi language={language} />
                    ))}
                  {view === "wallet" && <Wallet language={language} />}
                  {view === "menu" && <MenuReader language={language} />}
                  {view === "reviews" && (
                    <section className="sweeto-detail">
                      <span className="papu-action-icon">
                        <GoogleMark />
                      </span>
                      <h2>{t.review}</h2>
                      <p>{t.reviewText}</p>
                      {reviewUrl ? (
                        <a
                          className="sweeto-button"
                          href={reviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => reviewClick(apiBase)}
                        >
                          {t.writeReview}
                          <ArrowUpRight size={18} />
                        </a>
                      ) : (
                        <p role="status">{t.reviewUnavailable}</p>
                      )}
                    </section>
                  )}
                  {view === "missing" && (
                    <section className="sweeto-detail">
                      <h2>{t.missing}</h2>
                      <p>{t.missingText}</p>
                      <button className="sweeto-button" onClick={() => navigate("home")}>
                        <ArrowLeft size={18} />
                        {t.back}
                      </button>
                    </section>
                  )}
                </Sheet>
              )}
            </AnimatePresence>
          </div>
        </div>
      </MotionConfig>
    </VenueContext.Provider>
  );
};
