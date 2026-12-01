import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type MouseEvent,
} from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "papu-guest-motion/react";
import { ArrowLeft, ArrowUpRight, Globe2, ChevronDown, X } from "papu-guest-icons";
import { guestLanguages, isGuestLanguage, type Language } from "./catalog";
import { copy } from "./copy";
import { guestRequest, type VenueStatus } from "./api";
import { CardBack } from "./CardBack";
import { useLoyaltyCard } from "./useLoyaltyCard";
import { VenueContext } from "./VenueContext";
import { Wallet } from "./Wallet";
import { MenuReader } from "./MenuReader";
import { RestoreCard } from "./RestoreCard";
import { parseRecoveryLink } from "./recovery-link";
import { useWifiJoin } from "./useWifiJoin";
import { venueMenu } from "./MenuReader";
import { guestPath, guestRoute, venueId, type View } from "./route";
import { isStampIcon } from "./home/stamp-icons";
import { VenueHome, type VenueHomeData } from "./home/VenueHome";
import { venueThemeStyle } from "./home/theme";
import "./guest.css";
import "./destination-nav.css";
// Last, so the themed screens override the older stylesheets above.
import "./screens.css";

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
  return "pl";
};
const reviewClick = (apiBase: string) => {
  void fetch(`${apiBase}/venue/review-click`, {
    method: "POST",
    keepalive: true,
  }).catch(() => {});
};
interface VenueLanguageProps {
  language: Language;
  onChange: (next: Language) => void;
}

const VenueLanguage = ({ language, onChange }: VenueLanguageProps) => {
  return (
    <label className="papu-language">
      <Globe2 size={16} aria-hidden="true" />
      <span aria-hidden="true">{language.toUpperCase()}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select
        aria-label={copy[language].language}
        value={language}
        onChange={(event) => onChange(event.target.value as Language)}
      >
        {Object.entries(guestLanguages).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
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
        // Back on the home screen, focus returns to the card or tile that opened this one.
        const opener =
          document.querySelector<HTMLElement>(`.vh [data-destination="${view}"]`) ??
          document.querySelector<HTMLElement>(".vh [data-destination]");
        opener?.focus({ preventScroll: true });
      }
    };
  }, [view]);
  return (
    <motion.dialog
      ref={ref}
      className={`guest-dialog ${view === "menu" ? "guest-dialog-wide" : ""}${navigation ? " guest-destination" : ""}`}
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
        <button className="guest-close" type="button" aria-label={closeLabel} onClick={onClose}>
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
/** The venue's colours and font from the merchant dashboard, as the guest CSS variables. */
const fontStacks: Record<string, string> = {
  serif: 'Georgia, "Times New Roman", serif',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};
const themeStyle = (theme: VenueStatus["theme"]): CSSProperties => {
  const font = fontStacks[theme.font];
  return {
    // The new screens read --vh-*; the older detail screens read the names below.
    ...venueThemeStyle(theme),
    "--ink": theme.ink,
    "--blue": theme.ink,
    "--pine": theme.ink,
    "--accent": theme.accent,
    "--paper": theme.background,
    "--surface": theme.surface,
    "--muted": theme.muted,
    ...(font ? { fontFamily: font, "--headline": font, "--display": font } : {}),
  } as CSSProperties;
};

interface VenueMarkProps {
  venue: VenueStatus;
}

const VenueMark = ({ venue }: VenueMarkProps) => {
  const [unavailable, setUnavailable] = useState<string>();
  const logo = venue.logoUrl;
  return logo && unavailable !== logo ? (
    <img
      className="guest-venue-mark"
      data-custom-logo
      src={logo}
      alt={venue.name}
      width="398"
      height="63"
      onError={() => setUnavailable(logo)}
    />
  ) : (
    <span className="guest-venue-wordmark">{venue.name}</span>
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
  // The card turns over on the home screen; "/card" is the home with the card turned.
  const loyaltyCard = useLoyaltyCard(apiBase, view === "card");
  const wifiJoin = useWifiJoin(apiBase, Boolean(venue?.wifi), language);
  const t = copy[language];
  const venueName = venue?.name ?? "";
  const titles: Record<View, string> = {
    home: venueName,
    menu: t.menuTitle,
    card: t.card,
    wifi: t.homeWifi,
    reviews: t.review,
    missing: t.missing,
    restore: t.card,
    wallet: t.walletTitle,
  };
  const screenTitle = titles[view];
  const reviewUrl = venue?.reviewUrl;
  const photo = venue?.photoUrl;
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
    // Around the centred column (wider screens, overscroll), the page is the venue's paper.
    if (!venue) return;
    document.body.style.background = venue.theme.background;
    return () => {
      document.body.style.background = "";
    };
  }, [venue]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = view === "home" ? venueName : `${screenTitle} · ${venueName}`;
    try {
      localStorage.setItem("papupay-language", language);
    } catch {
      /* Optional storage. */
    }
  }, [language, screenTitle, venueName, view]);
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
      <main className="guest-venue-status">
        <h1>{venueError ? t.missing : t.openingVenue}</h1>
        <p>{venueError ? t.missingText : ""}</p>
        {venueError && (
          <button className="guest-button" onClick={() => location.reload()}>
            {t.retry}
          </button>
        )}
      </main>
    );
  const programText = venue.loyalty?.text?.pl;
  const homeData: VenueHomeData = {
    name: venue.name,
    address: venue.address,
    mapUrl: venue.mapUrl,
    logoUrl: venue.logoUrl,
    photoUrl: photo,
    theme: venue.theme,
    loyalty: venue.loyalty
      ? {
          goal: venue.loyalty.stampsRequired,
          programName: programText?.name,
          reward: programText?.reward,
          stampIcon: isStampIcon(venue.loyalty.stampIcon) ? venue.loyalty.stampIcon : undefined,
        }
      : null,
    card: loyaltyCard.card
      ? {
          stamps: loyaltyCard.card.stamps,
          rewardAvailable: !loyaltyCard.stale && loyaltyCard.card.rewardAvailable,
          freshKey: loyaltyCard.receipt?.key,
        }
      : null,
    hasMenu: Boolean(venueMenu(venue, language).pdf),
    hasWifi: Boolean(venue.wifi),
    wifiName: wifiJoin.ssid,
    hasReview: Boolean(reviewUrl),
  };
  return (
    <VenueContext.Provider value={{ venue, apiBase, navigate }}>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease }}>
        <div className="guest-guest" data-venue={id} style={themeStyle(venue.theme)}>
          <VenueHome
            data={homeData}
            language={language}
            languageControl={<VenueLanguage language={language} onChange={changeLanguage} />}
            cardFlipped={view === "card"}
            cardBack={
              <CardBack
                language={language}
                state={loyaltyCard}
                onFlipBack={() => navigate("home")}
              />
            }
            links={{
              card: { href: path("card"), onClick: (event) => route(event, "card") },
              menu: { href: path("menu"), onClick: (event) => route(event, "menu") },
              // Joining happens on the tap (see useWifiJoin); there's no Wi-Fi page.
              wifi: {
                href: path("home"),
                onClick: (event) => {
                  event.preventDefault();
                  void wifiJoin.join();
                },
              },
              reviews: reviewUrl
                ? { href: reviewUrl, external: true, onClick: () => reviewClick(apiBase) }
                : undefined,
            }}
          />
          <p className="vh-note" role="status" aria-live="polite">
            {wifiJoin.note && (
              <button key={wifiJoin.note.key} type="button" onClick={wifiJoin.dismiss}>
                {wifiJoin.note.text}
              </button>
            )}
          </p>
          <AnimatePresence mode="wait">
            {view !== "home" && view !== "card" && view !== "wifi" && (
              <Sheet
                key={view === "restore" ? "card" : view}
                navigation={
                  ["menu", "reviews", "restore", "wallet"].includes(view) ? (
                    <header className="guest-destination-nav">
                      <button
                        type="button"
                        className="guest-destination-back"
                        aria-label={t.returnToPrevious}
                        onClick={closeSheet}
                      >
                        <ArrowLeft size={19} aria-hidden="true" />
                      </button>
                      <span className="guest-destination-venue guest-destination-custom-venue">
                        <VenueMark venue={venue} />
                      </span>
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
                {view === "restore" && (
                  <RestoreCard
                    key={restoreLink?.token ?? "invalid"}
                    language={language}
                    token={restoreLink?.token ?? ""}
                    onRestored={() => {
                      loyaltyCard.reload();
                      enterRecoveredCard();
                    }}
                  />
                )}
                {view === "wallet" && <Wallet language={language} />}
                {view === "menu" && <MenuReader language={language} />}
                {view === "reviews" && (
                  <section className="guest-detail">
                    <span className="papu-action-icon">
                      <GoogleMark />
                    </span>
                    <h2>{t.review}</h2>
                    <p>{t.reviewText}</p>
                    {reviewUrl ? (
                      <a
                        className="guest-button"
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
                  <section className="guest-detail">
                    <h2>{t.missing}</h2>
                    <p>{t.missingText}</p>
                    <button className="guest-button" onClick={() => navigate("home")}>
                      <ArrowLeft size={18} />
                      {t.back}
                    </button>
                  </section>
                )}
              </Sheet>
            )}
          </AnimatePresence>
        </div>
      </MotionConfig>
    </VenueContext.Provider>
  );
};
