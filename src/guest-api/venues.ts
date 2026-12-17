import type { VenueSettings } from "./types.ts";

export const venueIdPattern = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

const defaultTheme = {
  background: "#faf6ed",
  ink: "#123c2d",
  accent: "#ff7938",
  muted: "#486253",
  surface: "#fff9ee",
  font: "bricolage",
};
const themePalette = {
  default: defaultTheme,
  berry: {
    ...defaultTheme,
    background: "#fff8fb",
    ink: "#64344e",
    accent: "#98546d",
    surface: "#f1dde7",
    muted: "#7c5970",
    font: "serif",
  },
  forest: {
    ...defaultTheme,
    background: "#f7faf4",
    ink: "#173c2b",
    accent: "#3d735a",
    surface: "#e2ede4",
    muted: "#5c7060",
    font: "system",
  },
};
type ThemeName = keyof typeof themePalette;
const fonts = ["bricolage", "dm-sans", "manrope", "serif", "system"];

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

/**
 * Sweeto's own artwork and details, from before the dashboard existed. They
 * show only where Sweeto's dashboard settings leave a field empty; the
 * dashboard always wins.
 */
export const sweetoVenueId = "sweeto";
const sweeto = {
  address: "Puławska 246 / 8, Warszawa",
  logoUrl: "/assets/sweeto/logo-blue.png",
  logoWhiteUrl: "/assets/sweeto/logo-white.png",
  photoUrl: "/assets/sweeto/matylda-puddle.webp",
  // The chocolate sauce running off the cake in the default cover photo.
  photoDrip: { x: 0.733, y: 0.99, width: 0.077, color: "#581f08" },
  mapUrl: "https://www.google.com/maps?cid=12629433022150019195",
  walletLocation: { latitude: 52.1720425, longitude: 21.0185431 },
  menuFallback: "/assets/sweeto/menu.pdf",
  menuImageUrl: "/assets/sweeto/menu-original.jpg",
  reviewUrl: "https://search.google.com/local/writereview?placeid=ChIJZSkE8-IzGUcRewjXh2vCRK8",
};
const isSweeto = (venue: Pick<VenueSettings, "id">) => venue.id === sweetoVenueId;

/** Sweeto's Google review link when its dashboard has none; other venues have no default. */
export const fallbackReviewUrl = (venue: Pick<VenueSettings, "id">) =>
  isSweeto(venue) ? sweeto.reviewUrl : null;

const cleanBrand = (venue: VenueSettings) => {
  const fallback = isSweeto(venue) ? sweeto : null;
  const address =
    typeof venue.address === "string" && venue.address.trim()
      ? venue.address.slice(0, 160)
      : (fallback?.address ?? "");
  const mapUrl = publicAsset(venue.mapUrl || fallback?.mapUrl);
  const sameAddress = fallback && address === fallback.address && mapUrl === fallback.mapUrl;
  const pin = venue.walletLocation ?? (sameAddress ? fallback.walletLocation : undefined);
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
      const valid =
        key === "font" ? fonts.includes(wanted ?? "") : /^#[0-9a-f]{6}$/i.test(wanted ?? "");
      return [key, valid ? wanted! : value];
    }),
  ) as typeof defaultTheme;

  const logoUrl = publicAsset(venue.logoUrl || fallback?.logoUrl);
  const photoUrl = publicAsset(venue.photoUrl || fallback?.photoUrl);
  // Sweeto's cover keeps its sauce animation only on the photo it was drawn for.
  const drip = fallback && photoUrl === fallback.photoUrl ? fallback.photoDrip : null;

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
    wifiUrl: features.wifi ? publicAsset(venue.wifiUrl) : null,
    menuItems: features.menu ? (venue.menuItems ?? []) : [],
    name: venue.name,
    address,
    logoUrl,
    // A white logo for dark backgrounds: only Sweeto's own, beside its own logo.
    logoWhiteUrl: fallback && logoUrl === fallback.logoUrl ? fallback.logoWhiteUrl : null,
    photoUrl,
    ...(drip ? { photoMotion: "sauce-drip" as const, photoDrip: drip } : {}),
    mapUrl,
    ...(hasPin ? { walletLocation: { latitude: pin!.latitude, longitude: pin!.longitude } } : {}),
    // Sweeto's printed menu, shown when its dashboard has no menu PDF.
    menuFallback: features.menu ? (fallback?.menuFallback ?? null) : null,
    menuImageUrl: features.menu ? (fallback?.menuImageUrl ?? null) : null,
    theme: {
      ...theme,
      motionTheme,
      ...(requested.font && fonts.includes(requested.font) ? { customFont: requested.font } : {}),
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
