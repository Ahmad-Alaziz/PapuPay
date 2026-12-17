import "server-only";
import { db } from "./db";
import type { LiveVenue } from "@/guest-api/types";
import type { ProgramCopy } from "./loyalty-rules";
import { getVenueDraft, getWifiPassword, type VenueDraft } from "./venues";

/** Branding and services use the same saved settings in the preview and public API. */
export const guestVenueSettings = (venue: { slug: string; name: string }, draft: VenueDraft) => ({
  id: venue.slug,
  features: draft.features,
  bannerMode: draft.bannerMode,
  instagram: draft.features.instagram ? draft.instagram : null,
  wifiUrl: draft.features.wifi ? draft.wifiUrl : null,
  menuItems: draft.features.menu
    ? draft.menuItems.map(
        ({ id, name, summary, translations, description, kcal, allergens, photo }) => ({
          summary,
          translations,
          id,
          name,
          description,
          kcal,
          allergens,
          photoUrl: photo?.url ?? null,
        }),
      )
    : [],
  name: venue.name,
  address: draft.address,
  mapUrl: draft.mapUrl || null,
  walletLocation: draft.walletLocation,
  logoWhiteUrl: draft.logoWhite?.url ?? null,
  logoUrl: draft.logo?.url ?? null,
  photoUrl: draft.banner?.url ?? null,
  theme: {
    ...draft.colors,
    motionTheme: draft.themePreset,
    ...(draft.font ? { font: draft.font } : {}),
  },
  reviewUrl: draft.reviewUrl || null,
  menuPdf: Object.fromEntries(
    Object.entries(draft.menuPdf).map(([language, pdf]) => [language, pdf?.url ?? null]),
  ),
});

/**
 * What the guest apps (App Clip, Android web app) get for a venue, read
 * straight from the dashboard's tables. Saves are live: there's no separate
 * publish step. Only venues switched to LIVE are served; for any other slug
 * guests get "venue not found".
 */
export const liveGuestVenue = async (slug: string): Promise<LiveVenue | null> => {
  const venue = await db.venue.findFirst({
    where: { slug, status: "LIVE" },
    select: { id: true, slug: true, name: true },
  });
  if (!venue) return null;

  const [draft, program] = await Promise.all([
    getVenueDraft(venue.id),
    db.loyaltyProgram.findUnique({
      where: { venueId: venue.id },
      select: { copy: true, stampIcon: true, versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
  ]);
  const wifi = draft.features.wifi ? draft.wifi : null;
  const password = wifi && wifi.security !== "NOPASS" ? await getWifiPassword(venue.id) : "";
  const version = program?.versions[0] ?? null;
  const copy = program?.copy as ProgramCopy | undefined;

  // The rules guests join under: the latest version, frozen when the loyalty
  // wizard is finished. Names and descriptions are display text, not rules,
  // so they come from the current programme.
  const loyalty = version
    ? {
        version: version.version,
        text: copy ?? null,
        stampIcon: program?.stampIcon ?? "finger-heart",
        reward: version.reward,
        stampsRequired: version.stampsRequired,
        earnMethod: version.earnMethod,
        amountPerStampMinor: version.amountPerStampMinor,
        currency: version.currency,
        maxPerTransaction: version.maxPerTransaction,
        maxPerDay: version.maxPerDay,
        expiryMonths: version.expiryMonths,
        requireReceipt: version.requireReceipt,
      }
    : null;

  const result = {
    /** The venue's ID in the dashboard, for its card store. */
    venueId: venue.id,
    settings: guestVenueSettings(venue, draft),
    wifi: wifi
      ? {
          ssid: wifi.ssid,
          security: wifi.security,
          password,
          hidden: wifi.hidden ? "true" : "false",
        }
      : null,
    loyalty,
  };
  // Changes whenever anything guests see changes, so the API can tell when to rebuild the venue.
  return { ...result, stamp: JSON.stringify(result) };
};

export type LiveGuestVenue = NonNullable<Awaited<ReturnType<typeof liveGuestVenue>>>;
