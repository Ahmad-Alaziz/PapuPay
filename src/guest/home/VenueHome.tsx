"use client";

import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, MapPin, Star, Wifi, type LucideIcon } from "papu-guest-icons";
import type { Language } from "../catalog";
import { homeCopy } from "./copy";
import { LoyaltyCardFace } from "./LoyaltyCardFace";
import { venueThemeStyle, type VenueTheme } from "./theme";
import "./venue-home.css";

/** Everything the home screen shows, from the dashboard (and the guest's own card). */
export interface VenueHomeData {
  name: string;
  address?: string | null;
  mapUrl?: string | null;
  logoUrl?: string | null;
  photoUrl?: string | null;
  theme: VenueTheme;
  /** The venue's loyalty programme; null when it has none. */
  loyalty: { goal: number; programName?: string | null; reward?: string | null } | null;
  /** The guest's card; null before they have one. */
  card: { stamps: number; rewardAvailable: boolean } | null;
  hasMenu: boolean;
  hasWifi: boolean;
  hasReview: boolean;
}

/** The parts the dashboard preview animates separately when a save changes them. */
export type VenueHomePart = "banner" | "identity" | "loyalty" | "menu" | "wifi" | "reviews";

export interface VenueHomeLink {
  href: string;
  external?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export interface VenueHomeProps {
  data: VenueHomeData;
  language: Language;
  /** The language switcher, top right. */
  languageControl: ReactNode;
  /** Where each part leads; the dashboard preview has none (it isn't interactive). */
  links?: Partial<Record<"card" | "menu" | "wifi" | "reviews", VenueHomeLink>>;
  /** Shows options the venue hasn't set up yet, dimmed (for the merchant's preview). */
  showUnavailable?: boolean;
  /** Wraps a part, e.g. in the preview's swipe animation. `value` changes when it does. */
  wrapPart?: (part: VenueHomePart, value: string, node: ReactNode) => ReactNode;
  /** Extra variables, e.g. the preview's phone height and status-bar inset. */
  style?: CSSProperties;
}

interface PartLinkProps {
  link?: VenueHomeLink;
  className: string;
  children: ReactNode;
  label?: string;
  /** The screen it opens; the guest app returns focus here when that screen closes. */
  destination: string;
}

/** A link in the guest app; a plain block in the preview. */
const PartLink = ({ link, className, children, label, destination }: PartLinkProps) => {
  return link ? (
    <a
      className={className}
      data-destination={destination}
      href={link.href}
      aria-label={label}
      target={link.external ? "_blank" : undefined}
      rel={link.external ? "noopener noreferrer" : undefined}
      onClick={link.onClick}
    >
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
};

interface VenueLogoProps {
  name: string;
  logoUrl?: string | null;
}

/** The venue's logo in a rounded tile; its initial when there's no logo. */
const VenueLogo = ({ name, logoUrl }: VenueLogoProps) => {
  const [failed, setFailed] = useState<string>();
  return (
    <span className="vh-logo">
      {logoUrl && failed !== logoUrl ? (
        <img src={logoUrl} alt={name} draggable={false} onError={() => setFailed(logoUrl)} />
      ) : (
        <span aria-label={name}>{name.trim().charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
};

interface TileProps {
  destination: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  link?: VenueHomeLink;
  missing?: boolean;
}

const Tile = ({ destination, icon: Icon, title, detail, link, missing = false }: TileProps) => {
  return (
    <PartLink
      destination={destination}
      link={missing ? undefined : link}
      className={missing ? "vh-tile vh-missing" : "vh-tile"}
    >
      <span className="vh-tile-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={1.9} />
      </span>
      <span className="vh-tile-title">
        {title}
        {link?.external && <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />}
      </span>
      <span className="vh-tile-detail">{detail}</span>
    </PartLink>
  );
};

/** The guest home screen. The guest app and the dashboard's phone preview both render it. */
export const VenueHome = ({
  data,
  language,
  languageControl,
  links = {},
  showUnavailable = false,
  wrapPart = (_part, _value, node) => node,
  style,
}: VenueHomeProps) => {
  const t = homeCopy[language];
  // The preview passes no links: nothing in it navigates.
  const interactive = Object.keys(links).length > 0;
  const tiles = [
    {
      part: "menu" as const,
      show: data.hasMenu || showUnavailable,
      node: (
        <Tile
          destination="menu"
          icon={BookOpen}
          title={t.menuTitle}
          detail={t.menuDetail}
          link={links.menu}
          missing={!data.hasMenu}
        />
      ),
    },
    {
      part: "wifi" as const,
      // Without saved details, guests can still ask the staff.
      show: true,
      node: (
        <Tile
          destination="wifi"
          icon={Wifi}
          title={t.wifiTitle}
          detail={data.hasWifi ? t.wifiReady : t.wifiAskStaff}
          link={links.wifi}
          missing={showUnavailable && !data.hasWifi}
        />
      ),
    },
    {
      part: "reviews" as const,
      show: data.hasReview || showUnavailable,
      node: (
        <Tile
          destination="reviews"
          icon={Star}
          title={t.reviewTitle}
          detail={t.reviewDetail}
          link={links.reviews}
          missing={!data.hasReview}
        />
      ),
    },
  ].filter((tile) => tile.show);

  return (
    <div className="vh" style={{ ...venueThemeStyle(data.theme), ...style }}>
      {wrapPart(
        "banner",
        data.photoUrl ?? "",
        <div className="vh-cover" data-photo={data.photoUrl ? "" : undefined}>
          {data.photoUrl && (
            <img src={data.photoUrl} alt="" draggable={false} fetchPriority="high" />
          )}
        </div>,
      )}

      <header className="vh-header">
        {wrapPart(
          "identity",
          `logo|${data.logoUrl ?? ""}`,
          <VenueLogo name={data.name} logoUrl={data.logoUrl} />,
        )}
        <div className="vh-language">{languageControl}</div>
      </header>

      <main className="vh-body">
        {wrapPart(
          "identity",
          `${data.name}|${data.address ?? ""}|${data.mapUrl ?? ""}`,
          <div className="vh-identity">
            <h1>{data.name}</h1>
            {data.address &&
              (data.mapUrl && interactive ? (
                <a
                  className="vh-address"
                  href={data.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${data.address} — ${t.openInMaps}`}
                >
                  <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{data.address}</span>
                </a>
              ) : (
                <p className="vh-address">
                  <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{data.address}</span>
                </p>
              ))}
          </div>,
        )}

        {(data.loyalty || showUnavailable) &&
          wrapPart(
            "loyalty",
            JSON.stringify([data.loyalty, data.card, data.logoUrl, data.name]),
            data.loyalty ? (
              <PartLink
                link={links.card}
                className="vh-card-link"
                label={t.loyaltyFallback}
                destination="card"
              >
                <LoyaltyCardFace
                  language={language}
                  venueName={data.name}
                  logoUrl={data.logoUrl}
                  programName={data.loyalty.programName}
                  reward={data.loyalty.reward}
                  goal={data.loyalty.goal}
                  stamps={data.card?.stamps ?? null}
                  rewardAvailable={data.card?.rewardAvailable}
                />
              </PartLink>
            ) : (
              <div className="vh-card-placeholder vh-missing">{t.loyaltyFallback}</div>
            ),
          )}

        <nav className="vh-grid" aria-label={t.services}>
          {tiles.map((tile) => (
            <div className="vh-grid-cell" key={tile.part}>
              {wrapPart(
                tile.part,
                `${tile.part}|${data.hasMenu}|${data.hasWifi}|${data.hasReview}`,
                tile.node,
              )}
            </div>
          ))}
        </nav>

        <footer className="vh-footer">
          <img src="/assets/papupay-wordmark.svg" alt="PapuPay" width={92} height={23} />
        </footer>
      </main>
    </div>
  );
};
