import type { VenueSettings } from "./types.ts";

export const venueIdPattern = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

const defaultTheme = {
  background: "#fffcf7",
  ink: "#0c477b",
  accent: "#1765a8",
  muted: "#647382",
  surface: "#e8f0f8",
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

const cleanBrand = (venue: VenueSettings) => {
  const address = typeof venue.address === "string" ? venue.address.slice(0, 160) : "";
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
      const valid =
        key === "font" ? fonts.includes(wanted ?? "") : /^#[0-9a-f]{6}$/i.test(wanted ?? "");
      return [key, valid ? wanted! : value];
    }),
  ) as typeof defaultTheme;

  return {
    id: venue.id,
    name: venue.name,
    address,
    logoUrl: publicAsset(venue.logoUrl),
    logoWhiteUrl: publicAsset(venue.logoWhiteUrl),
    photoUrl: publicAsset(venue.photoUrl),
    mapUrl: publicAsset(venue.mapUrl),
    ...(hasPin ? { walletLocation: { latitude: pin!.latitude, longitude: pin!.longitude } } : {}),
    theme: { ...theme, motionTheme },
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
