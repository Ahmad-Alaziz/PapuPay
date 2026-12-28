import { useId, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import {
  Instagram,
  ArrowRight,
  ArrowUpRight,
  Send,
  Gift,
  BookOpen,
  ChevronDown,
  Globe2,
  MapPin,
  Star,
  Wifi as WifiIcon,
  type LucideIcon,
} from "papu-guest-icons";
import { PapupayLogo } from "@/components/brand/papupay-logo";
import type { Language } from "./catalog";
import { guestLanguages } from "./catalog";
import { copy } from "./copy";
import type { LoyaltyCard, VenueStatus } from "./api";
import { venueFontStack } from "./home/theme";
import { EarnedStamp } from "./home/EarnedStamp";
import { customStampIcon } from "./home/stamp-icons";
import { feedbackCopy } from "./Feedback";
import type { View } from "./route";
import { attachTicketPull } from "./ticketPull";
import "./guest.css";
import "./experience.css";

export interface GuestHomeVenue extends Pick<
  VenueStatus,
  | "id"
  | "name"
  | "address"
  | "logoWhiteUrl"
  | "reviewUrl"
  | "theme"
  | "menuPdf"
  | "menuItems"
  | "features"
  | "instagram"
  | "wifiUrl"
  | "bannerMode"
  | "menuFallback"
  | "menuImageUrl"
> {
  loyalty?: Pick<NonNullable<VenueStatus["loyalty"]>, "stampIcon" | "stampsRequired">;
  logoUrl: string | null;
  photoUrl: string | null;
  mapUrl?: string | null;
  wifi?: { ssid: string };
}

const luminance = (hex: string) => {
  const values = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
};
const readableInk = (bg: string, preferred: string) => {
  const a = luminance(bg),
    b = luminance(preferred);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5
    ? preferred
    : a > 0.179
      ? "#000000"
      : "#ffffff";
};
export const guestAppearance = (theme: GuestHomeVenue["theme"]) => {
  const themed = theme.motionTheme && theme.motionTheme !== "default";
  const font = theme.customFont ?? (themed ? theme.font : null);
  const fontFamily = font ? venueFontStack(font) : undefined;
  return {
    "--ink": theme.ink,
    "--paper": theme.background,
    "--surface": theme.surface,
    "--accent": theme.accent,
    "--muted": theme.muted,
    "--line": `color-mix(in srgb, ${theme.ink} 20%, ${theme.background})`,
    "--guest-green": theme.ink,
    "--card-highlight": `color-mix(in srgb, ${theme.ink} 70%, ${theme.accent})`,
    "--guest-orange": theme.accent,
    "--on-accent": readableInk(theme.accent, theme.ink),
    "--on-ink": readableInk(theme.ink, "#fff8e9"),
    ...(fontFamily && {
      "--headline": fontFamily,
      "--display": fontFamily,
      "--guest-title-font": fontFamily,
      fontFamily,
    }),
  } as CSSProperties;
};

export type GuestHomeBalance = Pick<LoyaltyCard, "stamps" | "goal" | "rewardAvailable">;
export type GuestHomePart = "identity" | "banner" | "menu" | "loyalty" | "wifi" | "reviews";
type Destination = Exclude<View, "missing">;

interface GuestHomeProps {
  venue: GuestHomeVenue;
  language: Language;
  balance: GuestHomeBalance | null | "pending" | "failed";
  path?: (view: Destination) => string;
  onRoute?: (event: MouseEvent<HTMLAnchorElement>, view: Destination) => void;
  onReview?: () => void;
  previewReviews?: boolean;
  onLanguageChange?: (language: Language) => void;
  welcome?: boolean;
  wrapPart?: (part: GuestHomePart, value: string, node: ReactNode) => ReactNode;
}

interface VenueLanguageProps {
  language: Language;
  onChange?: (next: Language) => void;
}

export const VenueLanguage = ({ language, onChange }: VenueLanguageProps) => {
  const Control = onChange ? "label" : "span";
  return (
    <Control className="papu-language">
      <Globe2 size={16} aria-hidden="true" />
      <span aria-hidden="true">{language.toUpperCase()}</span>
      <ChevronDown size={13} aria-hidden="true" />
      {onChange && (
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
      )}
    </Control>
  );
};

interface VenueMarkProps {
  venue: GuestHomeVenue;
  onPhoto?: boolean;
}

export const VenueMark = ({ venue, onPhoto = false }: VenueMarkProps) => {
  const [mark, setMark] = useState<{ src: string; failed: boolean }>();
  const logo = onPhoto ? venue.logoWhiteUrl || venue.logoUrl : venue.logoUrl;
  return logo && !(mark?.src === logo && mark.failed) ? (
    <img
      className="sweeto-venue-mark"
      data-custom-logo
      src={logo}
      alt={venue.name}
      width="398"
      height="63"
      data-pending={mark?.src !== logo || undefined}
      onLoad={() => setMark({ src: logo, failed: false })}
      onError={() => setMark({ src: logo, failed: true })}
    />
  ) : (
    <span className="sweeto-venue-wordmark">{venue.name}</span>
  );
};

interface HomeActionProps {
  icon?: LucideIcon;
  children?: ReactNode;
  label: string;
  detail?: string;
  destination: Exclude<View, "home" | "missing">;
  href?: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  external?: boolean;
  pullable?: boolean;
  primary?: boolean;
}

const HomeAction = ({
  icon: Icon,
  children,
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
      ref={pullable && href ? attachTicketPull : undefined}
      className={`venue-action${primary ? " venue-primary" : ""}`}
      data-destination={destination}
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      onClick={onClick}
    >
      {Icon && (
        <span className="venue-symbol" aria-hidden="true">
          <Icon size={26} strokeWidth={1.8} />
        </span>
      )}
      <span className="venue-action-copy">
        <span className="venue-action-label">{label}</span>
        {detail && <span className="venue-action-detail">{detail}</span>}
        {children}
      </span>
      <span className={pullable ? "venue-tail papu-ticket-stub" : "venue-tail"} aria-hidden="true">
        <span className="venue-arrow">
          <Direction size={16} strokeWidth={1.8} />
        </span>
      </span>
    </a>
  );
};

export const GuestHome = ({
  venue,
  language,
  balance: result,
  path,
  onRoute,
  onReview,
  previewReviews = false,
  onLanguageChange,
  welcome = false,
  wrapPart = (_part, _value, node) => node,
}: GuestHomeProps) => {
  const balance = typeof result === "string" ? null : result;
  const t = copy[language];
  const headingId = useId();
  const [cover, setCover] = useState<{ src: string; failed: boolean }>();
  const photo = cover?.failed && cover.src === venue.photoUrl ? null : venue.photoUrl;
  const loadingPhoto = photo && cover?.src !== photo;
  const reviewUrl = venue.features?.reviews === false ? null : venue.reviewUrl;
  const showMenu =
    venue.features?.menu !== false &&
    (venue.menuItems?.length ||
      venue.menuImageUrl ||
      venue.menuFallback ||
      Object.values(venue.menuPdf ?? {}).some(Boolean));
  const wifi = venue.features?.wifi !== false && (venue.wifi?.ssid || venue.wifiUrl);
  const goal = balance?.goal ?? venue.loyalty?.stampsRequired;
  const icon = customStampIcon(venue.loyalty?.stampIcon);
  const feedback = feedbackCopy(language);
  const showReviews = reviewUrl || previewReviews;
  const compact = Boolean(wifi && venue.features?.feedback && showReviews);
  const feedbackLabel = { ar: "اقتراحات", en: "Feedback", pl: "Sugestie", ru: "Идеи", uk: "Ідеї" }[
    language
  ];
  const reviewLabel = { ar: "قيّمنا", en: "Rate us", pl: "Oceń nas", ru: "Оценить", uk: "Оцінити" }[
    language
  ];
  const Main = path ? "main" : "div";
  const menuAction = wrapPart(
    "menu",
    JSON.stringify(venue.menuPdf ?? null),
    <HomeAction
      icon={BookOpen}
      label={t.menu}
      destination="menu"
      href={path?.("menu")}
      onClick={(event) => onRoute?.(event, "menu")}
      primary
    />,
  );
  const wifiAction = wrapPart(
    "wifi",
    venue.wifi?.ssid ?? "",
    <HomeAction
      icon={WifiIcon}
      label={compact ? "Wi-Fi" : t.homeWifi}
      destination="wifi"
      external={Boolean(venue.wifiUrl)}
      href={path && (venue.wifiUrl || path("wifi"))}
      onClick={(event) => {
        if (!venue.wifiUrl) onRoute?.(event, "wifi");
      }}
    />,
  );
  const reviewAction = wrapPart(
    "reviews",
    reviewUrl ?? "",
    <HomeAction
      icon={Star}
      label={compact ? reviewLabel : reviewUrl ? t.reviewAction : t.review}
      destination="reviews"
      href={path && (reviewUrl || path("reviews"))}
      external={Boolean(reviewUrl)}
      onClick={(event) => (reviewUrl ? onReview?.() : onRoute?.(event, "reviews"))}
    />,
  );

  return (
    <>
      <div className="venue-front" data-arrival={welcome || undefined}>
        <header className="papu-header">
          {wrapPart(
            "identity",
            JSON.stringify([venue.name, venue.logoUrl, venue.logoWhiteUrl]),
            <a
              className="sweeto-venue-brand-link"
              href={path?.("home")}
              onClick={(event) => onRoute?.(event, "home")}
            >
              <VenueMark venue={venue} onPhoto />
            </a>,
          )}
          <div className="venue-tools">
            {venue.instagram && (
              <a
                className="venue-instagram"
                href={path ? `https://www.instagram.com/${venue.instagram}/` : undefined}
                target="_blank"
                rel="noopener noreferrer"
                title={`@${venue.instagram}`}
                aria-label={`Instagram @${venue.instagram}`}
              >
                <Instagram size={22} strokeWidth={2} aria-hidden />
              </a>
            )}
            <VenueLanguage language={language} onChange={onLanguageChange} />
          </div>
        </header>
        <Main className="venue-main">
          {wrapPart(
            "banner",
            photo ?? "",
            <section
              className="venue-photo"
              data-mode={venue.bannerMode ?? "full"}
              data-waiting={loadingPhoto || undefined}
              aria-labelledby={headingId}
            >
              {photo && (
                <img
                  className="venue-image"
                  key={photo}
                  src={photo}
                  alt=""
                  width="1200"
                  height="1200"
                  fetchPriority={welcome ? "high" : "low"}
                  data-pending={loadingPhoto || undefined}
                  onLoad={() => setCover({ src: photo, failed: false })}
                  onError={() => setCover({ src: photo, failed: true })}
                  draggable={false}
                />
              )}
              <h1 id={headingId} className="sweeto-sr-only">
                {venue.name}
              </h1>
              {!photo && <PapupayLogo variant="mark" size={138} />}
              {photo && venue.bannerMode !== "cutout" && (
                <span aria-hidden className="cover-stars">
                  ✦
                </span>
              )}
            </section>,
          )}
          <nav className="venue-actions" aria-label={t.guestServices}>
            {Boolean(showMenu) && menuAction}
            {venue.features?.loyalty !== false &&
              Boolean(goal) &&
              wrapPart(
                "loyalty",
                JSON.stringify([balance, icon, icon === "logo" ? venue.logoUrl : null]),
                <HomeAction
                  label={!balance ? t.openCard : t.homeCard}
                  destination="card"
                  detail={
                    result === "pending"
                      ? undefined
                      : balance
                        ? balance.rewardAvailable
                          ? t.homeReward
                          : `${balance.stamps} ${t.from} ${balance.goal} ${t.progress}`
                        : t.cardNote
                  }
                  href={path?.("card")}
                  onClick={(event) => onRoute?.(event, "card")}
                  pullable
                >
                  {result === "pending" ? (
                    <span className="venue-balance-pending" role="status">
                      <span className="sweeto-sr-only">{t.loading}</span>
                    </span>
                  ) : (
                    result !== "failed" &&
                    goal &&
                    goal <= 12 && (
                      <span className="venue-progress" aria-hidden>
                        {Array.from({ length: goal }, (_, i) => (
                          <span key={i} data-earned={i < (balance?.stamps ?? 0) || undefined}>
                            {i < (balance?.stamps ?? 0) ? (
                              icon ? (
                                <EarnedStamp icon={icon} logoUrl={venue.logoUrl} />
                              ) : (
                                <PapupayLogo variant="mark" size={18} />
                              )
                            ) : i === goal - 1 ? (
                              <Gift size={16} />
                            ) : null}
                          </span>
                        ))}
                      </span>
                    )
                  )}
                </HomeAction>,
              )}
            <div className="venue-services" data-compact={compact || undefined}>
              {wifi && wifiAction}
              {showReviews && reviewAction}
              {venue.features?.feedback && (
                <HomeAction
                  icon={Send}
                  destination="feedback"
                  label={compact ? feedbackLabel : feedback.title}
                  detail={compact ? undefined : feedback.send}
                  href={path?.("feedback")}
                  onClick={(event) => onRoute?.(event, "feedback")}
                />
              )}
            </div>
          </nav>
        </Main>
        <footer className="venue-footer">
          <div className="venue-contact">
            {wrapPart(
              "identity",
              JSON.stringify([venue.address, venue.mapUrl]),
              venue.address && (
                <div className="papu-footer-location">
                  <MapPin size={15} strokeWidth={1.8} aria-hidden="true" />
                  {venue.mapUrl ? (
                    <a
                      href={path ? venue.mapUrl : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {venue.address}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  ) : (
                    <span>{venue.address}</span>
                  )}
                </div>
              ),
            )}
          </div>
          <PapupayLogo size={20} />
        </footer>
      </div>
    </>
  );
};
