import "server-only";
import { db } from "./db";
import type { ProgramCopy } from "./loyalty-rules";
import { getVenueDraft, getWifiPassword } from "./venues";

/**
 * What the guest apps (App Clip, Android web app) get for a venue, read
 * straight from the dashboard's tables. Saves are live: there's no separate
 * publish step. Only venues switched to LIVE are served; anything else falls
 * back to the venues built into server/venues.mjs, or "venue not found".
 *
 * The shape matches what server/api.mjs expects from server/venues.mjs, so the
 * guest API serves dashboard venues the same way as the built-in ones.
 */
export async function liveGuestVenue(slug: string) {
  const venue = await db.venue.findFirst({
    where: { slug, status: "LIVE" },
    select: { id: true, slug: true, name: true },
  });
  if (!venue) return null;

  const [draft, program] = await Promise.all([
    getVenueDraft(venue.id),
    db.loyaltyProgram.findUnique({
      where: { venueId: venue.id },
      select: { copy: true, versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
  ]);
  const wifi = draft.wifi;
  const password = wifi && wifi.security !== "NOPASS" ? await getWifiPassword(venue.id) : "";
  const version = program?.versions[0] ?? null;
  const copy = program?.copy as ProgramCopy | undefined;

  const settings = {
    id: venue.slug,
    name: venue.name,
    address: draft.address,
    mapUrl: draft.mapUrl || null,
    logoUrl: draft.logo?.url ?? null,
    logoWhiteUrl: draft.logoWhite?.url ?? null,
    photoUrl: draft.banner?.url ?? null,
    // No Sweeto-style photo animation for dashboard venues.
    photoMotion: null,
    theme: { motionTheme: draft.themePreset, ...(draft.font ? { font: draft.font } : {}) },
    reviewUrl: draft.reviewUrl || null,
    menuPdf: Object.fromEntries(Object.entries(draft.menuPdf).map(([language, pdf]) => [language, pdf?.url ?? null])),
  };

  // The rules guests join under: the latest version, frozen when the loyalty
  // wizard is finished. Names and descriptions are display text, not rules,
  // so they come from the current programme.
  const loyalty = version
    ? {
        version: version.version,
        text: copy ?? null,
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
    settings,
    wifi: wifi
      ? { ssid: wifi.ssid, security: wifi.security, password, hidden: wifi.hidden ? "true" : "false" }
      : null,
    loyalty,
  };
  // Changes whenever anything guests see changes, so the API can tell when to rebuild the venue.
  return { ...result, stamp: JSON.stringify(result) };
}

export type LiveGuestVenue = NonNullable<Awaited<ReturnType<typeof liveGuestVenue>>>;
