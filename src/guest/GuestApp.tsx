import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "papu-guest-motion/react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Badge,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Globe2,
  MapPin,
  Star,
  Wifi as WifiIcon,
  X,
  type LucideIcon,
} from "papu-guest-icons";
import { PapupayLogo } from "@/components/brand/papupay-logo";
import { guestLanguages, isGuestLanguage, type Language } from "./catalog";
import { copy } from "./copy";
import { guestRequest, type LoyaltyCard, type VenueStatus } from "./api";
import { Loyalty } from "./Loyalty";
import { MenuReader } from "./MenuReader";
import { PapuWelcomeMark } from "./PapuWelcomeMark";
import { parseRecoveryLink } from "./recovery-link";
import { RestoreCard } from "./RestoreCard";
import { guestPath, guestRoute, venueId, type View } from "./route";
import { attachTicketPull } from "./ticketPull";
import { VenueContext } from "./VenueContext";
import { Wallet } from "./Wallet";
import { Wifi } from "./Wifi";
import "./guest.css";
import "./destination-nav.css";

// Sweeto's own artwork, which the guest API sends while Sweeto's dashboard
// leaves those fields empty (src/guest-api/venues.ts). Sweeto has its own
// look; every other venue gets the standard design (its palette is fixed).
const sweetoPhoto = "/assets/sweeto/matylda-puddle.webp";
const sweetoLogo = "/assets/sweeto/logo-blue.png";
const sweetoFeaturedPhoto = "/assets/sweeto/matylda-table.webp";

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
        const homeAction = document.querySelector<HTMLElement>(
          `.papu-home-actions [data-destination="${view}"]`,
        );
        (
          homeAction ??
          document.querySelector<HTMLElement>('.papu-home-action[data-destination="menu"]')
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

interface VenueMarkProps {
  venue: VenueStatus;
  onPhoto?: boolean;
}

const VenueMark = ({ venue, onPhoto = false }: VenueMarkProps) => {
  const [unavailable, setUnavailable] = useState<string>();
  const logo = onPhoto ? venue.logoWhiteUrl || venue.logoUrl : venue.logoUrl;
  const sweetoIdentity = venue.id === "sweeto" && venue.logoUrl === sweetoLogo;
  return logo &&
    unavailable !== logo &&
    (!sweetoIdentity || venue.name.toLowerCase() === "sweeto") ? (
    <img
      className="sweeto-venue-mark"
      data-custom-logo={!sweetoIdentity || undefined}
      src={logo}
      alt={venue.name}
      width="398"
      height="63"
      onError={() => setUnavailable(logo)}
    />
  ) : (
    <span className="sweeto-venue-wordmark">{venue.name}</span>
  );
};

interface FooterBrandProps {
  welcome: boolean;
}

const FooterBrand = ({ welcome }: FooterBrandProps) => {
  return (
    <span className="papu-footer-brand">
      <PapuWelcomeMark eligible={welcome} />
      <PapupayLogo variant="wordmark" size={26} />
    </span>
  );
};

interface HomeActionProps {
  icon: LucideIcon;
  label: string;
  detail?: string;
  destination: Exclude<View, "home" | "missing">;
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  external?: boolean;
  pullable?: boolean;
  primary?: boolean;
}

const HomeAction = ({
  icon: Icon,
  label,
  detail,
  destination,
  href,
  onClick,
  external = false,
  pullable = false,
  primary = false,
}: HomeActionProps) => {
  const Direction = external ? ArrowUpRight : ArrowRight;
  return (
    <a
      ref={pullable ? attachTicketPull : undefined}
      className={`papu-home-action${primary ? " papu-home-action-primary" : ""}`}
      data-destination={destination}
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      onClick={onClick}
    >
      <span className="papu-action-icon" aria-hidden="true">
        <Icon className="papu-action-symbol" size={21} strokeWidth={1.8} />
      </span>
      <span className="papu-action-copy">
        <span className="papu-action-label">{label}</span>
        {detail && <span className="papu-action-detail">{detail}</span>}
      </span>
      <span
        className={pullable ? "papu-action-tail papu-ticket-stub" : "papu-action-tail"}
        aria-hidden="true"
      >
        <span className="papu-action-arrow">
          <Direction size={16} strokeWidth={1.8} />
        </span>
      </span>
    </a>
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
  const [balance, setBalance] = useState<Pick<
    LoyaltyCard,
    "stamps" | "goal" | "rewardAvailable"
  > | null>(null);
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
  const isSweeto = id === "sweeto";
  const usesTicketLayout = isSweeto || id === "cafe-papaya";
  const defaultSweetoCover = isSweeto && (!venue?.photoUrl || venue.photoUrl === sweetoPhoto);
  const photo = defaultSweetoCover ? sweetoFeaturedPhoto : venue?.photoUrl;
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
    document.title = view === "home" ? venueName : `${screenTitle} · ${venueName}`;
    try {
      localStorage.setItem("papupay-language", language);
    } catch {
      /* Optional storage. */
    }
  }, [language, screenTitle, venueName, view]);
  useEffect(() => {
    if (view !== "home" || !apiBase) return;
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
  }, [apiBase, view]);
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
  const menuAction = (
    <HomeAction
      icon={BookOpen}
      label={t.menu}
      destination="menu"
      href={path("menu")}
      onClick={(event) => route(event, "menu")}
      primary
    />
  );
  const utilities = (
    <>
      <HomeAction
        icon={WifiIcon}
        label={t.homeWifi}
        destination="wifi"
        detail={!venue.wifi ? t.homeWifiAtCounter : undefined}
        href={path("wifi")}
        onClick={(event) => route(event, "wifi")}
      />
      <HomeAction
        icon={Star}
        label={reviewUrl ? t.reviewAction : t.review}
        destination="reviews"
        href={reviewUrl || path("reviews")}
        external={Boolean(reviewUrl)}
        onClick={(event) => (reviewUrl ? reviewClick(apiBase) : route(event, "reviews"))}
      />
    </>
  );

  return (
    <VenueContext.Provider value={{ venue, apiBase, navigate }}>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease }}>
        <div
          className="sweeto-guest"
          data-venue={id}
          data-home-layout={usesTicketLayout ? "tickets" : undefined}
        >
          <header className="papu-header">
            <a
              className="sweeto-venue-brand-link"
              href={path("home")}
              onClick={(event) => route(event, "home")}
            >
              <VenueMark venue={venue} onPhoto />
            </a>
            <VenueLanguage language={language} onChange={changeLanguage} />
          </header>
          <main className="papu-home">
            <section
              className="papu-cover"
              aria-labelledby="guest-welcome"
              data-custom-cover={!defaultSweetoCover || undefined}
            >
              {photo && (
                <img
                  className="papu-cover-photo"
                  key={photo}
                  src={photo}
                  alt=""
                  width={defaultSweetoCover ? 1170 : 1296}
                  height={defaultSweetoCover ? 1170 : 864}
                  fetchPriority="high"
                  draggable={false}
                  onError={
                    isSweeto
                      ? (event) => {
                          const image = event.currentTarget;
                          if (image.dataset.fallback) return;
                          image.dataset.fallback = "true";
                          image.src = defaultSweetoCover
                            ? "/assets/sweeto/matylda.webp"
                            : sweetoFeaturedPhoto;
                        }
                      : undefined
                  }
                />
              )}
              {usesTicketLayout ? (
                <>
                  <h1 id="guest-welcome" className="sweeto-sr-only">
                    {venue.name}
                  </h1>
                  {defaultSweetoCover && (
                    <div className="papu-cover-copy papu-home-width">
                      <p className="papu-cover-dish">{t.gallery[0]}</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="papu-cover-copy papu-home-width">
                  <h1 id="guest-welcome">{venue.name}</h1>
                  {menuAction}
                </div>
              )}
            </section>
            <nav className="papu-home-actions papu-home-width" aria-label={t.guestServices}>
              <div className="papu-home-action-group">
                {usesTicketLayout && menuAction}
                <HomeAction
                  icon={usesTicketLayout ? ClipboardList : Badge}
                  label={usesTicketLayout && !balance ? t.openCard : t.homeCard}
                  destination="card"
                  detail={
                    balance
                      ? balance.rewardAvailable
                        ? t.homeReward
                        : `${balance.stamps} ${t.from} ${balance.goal} ${t.progress}`
                      : t.cardNote
                  }
                  href={path("card")}
                  onClick={(event) => route(event, "card")}
                  pullable
                />
                {utilities}
              </div>
            </nav>
          </main>
          <footer className="papu-footer papu-home-width">
            {venue.address && (
              <div className="papu-footer-location">
                <MapPin size={15} strokeWidth={1.8} aria-hidden="true" />
                {venue.mapUrl ? (
                  <a href={venue.mapUrl} target="_blank" rel="noopener noreferrer">
                    {venue.address}
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                ) : (
                  <span>{venue.address}</span>
                )}
              </div>
            )}
            <FooterBrand welcome={isSweeto && view === "home"} />
          </footer>
          <AnimatePresence mode="wait">
            {view !== "home" && (
              <Sheet
                key={view === "restore" ? "card" : view}
                navigation={
                  isSweeto && ["menu", "card", "wifi", "reviews", "restore"].includes(view) ? (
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
                {view === "wifi" && <Wifi language={language} />}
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
      </MotionConfig>
    </VenueContext.Provider>
  );
};
