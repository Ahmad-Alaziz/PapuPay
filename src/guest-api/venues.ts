import { instagramHandle } from "../merchant/instagram.ts";
import type { VenueSettings } from "./types.ts";

export const venueIdPattern = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

import {
  themePresets as themePalette,
  fonts,
  type ThemePreset as ThemeName,
} from "../merchant/venue-rules.ts";
const defaultTheme = themePalette.default;
const validFont = (font?: string) => fonts.some((value) => value === font);
const publicAsset = (value: unknown) => {
  if (typeof value !== "string") return null;
  if (/^\/(?![\\/])[\w./@%-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

const cleanBrand = (venue: VenueSettings) => {
  const address = venue.address?.trim().slice(0, 160) ?? "";
  const mapUrl = publicAsset(venue.mapUrl);
  const pin = venue.walletLocation;
  const hasPin =
    Number.isFinite(pin?.latitude) &&
    Math.abs(pin!.latitude) <= 90 &&
    Number.isFinite(pin!.longitude) &&
    Math.abs(pin!.longitude) <= 180;
  const requestedTheme = venue.theme?.motionTheme ?? "";
  const motionTheme: ThemeName = Object.hasOwn(themePalette, requestedTheme)
    ? (requestedTheme as ThemeName)
    : "default";
  const requested = (venue.theme ?? {}) as Record<string, string | undefined>;
  const theme = Object.fromEntries(
    Object.entries(themePalette[motionTheme]).map(([key, value]) => {
      const wanted = requested[key];
      const valid = key === "font" ? validFont(wanted) : /^#[0-9a-f]{6}$/i.test(wanted ?? "");
      return [key, valid ? wanted! : value];
    }),
  ) as typeof defaultTheme;

  const features = venue.features ?? {
    menu: true,
    loyalty: true,
    wifi: true,
    reviews: true,
    feedback: false,
  };
  return {
    id: venue.id,
    features,
    bannerMode: venue.bannerMode ?? "full",
    instagram: features.instagram ? instagramHandle(venue.instagram ?? "") : null,
    wifiUrl: features.wifi ? publicAsset(venue.wifiUrl) : null,
    menuItems: features.menu ? (venue.menuItems ?? []) : [],
    name: venue.name,
    address,
    logoUrl: publicAsset(venue.logoUrl),
    logoWhiteUrl: publicAsset(venue.logoWhiteUrl),
    photoUrl: publicAsset(venue.photoUrl),
    mapUrl,
    ...(hasPin ? { walletLocation: { latitude: pin!.latitude, longitude: pin!.longitude } } : {}),
    theme: {
      ...theme,
      motionTheme,
      ...(requested.font && validFont(requested.font) ? { customFont: requested.font } : {}),
    },
  };
};

/** What the guest apps show for a live venue, entirely from dashboard settings. */
export type Brand = ReturnType<typeof cleanBrand>;

export const guestBrand = (venue: VenueSettings): Brand => {
  if (
    !venue ||
    typeof venue.id !== "string" ||
    !venueIdPattern.test(venue.id) ||
    typeof venue.name !== "string" ||
    !venue.name.trim() ||
    venue.name.length > 80
  ) {
    throw new Error("A venue needs a valid ID and name.");
  }
  return cleanBrand(venue);
};
