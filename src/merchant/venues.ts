import "server-only";
import { colorsSchema, pinSchema, featuresSchema, menuItemsSchema } from "./guest-options";
import { cache } from "react";
import { notFound } from "next/navigation";
import { canEditSettings, requireOrganization, requireOrganizationById } from "./auth/organization";
import { db } from "./db";
import { decryptSecret } from "./secrets";
import { publicUrl } from "./storage";
import { menuLanguages, themePresets, type MenuLanguage, type ThemePreset } from "./venue-rules";

/** A venue in the organisation named in the URL that the user may configure, or a 404. */
export const requireVenue = async (organizationSlug: string, venueSlug: string) => {
  const context = await requireOrganization(organizationSlug, canEditSettings);
  const venue = context.organization.venues.find((v) => v.slug === venueSlug);
  if (!venue) notFound();
  return { context, venue };
};

/** Same check for actions, which receive the venue's ID. */
export const requireVenueById = async (venueId: unknown) => {
  if (typeof venueId !== "string" || !/^[0-9a-f-]{36}$/.test(venueId)) return null;
  const owner = await db.venue.findUnique({
    where: { id: venueId },
    select: { organizationId: true },
  });
  if (!owner) return null;
  const context = await requireOrganizationById(owner.organizationId, canEditSettings);
  const venue = context.organization.venues.find((v) => v.id === venueId);
  return venue ? { context, venue } : null;
};

/**
 * A venue for the Counter: everyone in the merchant may stamp, staff included.
 * Undoing an event is checked separately (owners and managers).
 */
export const requireCounterVenue = async (organizationSlug: string, venueSlug: string) => {
  const context = await requireOrganization(organizationSlug);
  const venue = context.organization.venues.find((v) => v.slug === venueSlug);
  if (!venue) notFound();
  return { context, venue };
};

export const requireCounterVenueById = async (venueId: unknown) => {
  if (typeof venueId !== "string" || !/^[0-9a-f-]{36}$/.test(venueId)) return null;
  const owner = await db.venue.findUnique({
    where: { id: venueId },
    select: { organizationId: true },
  });
  if (!owner) return null;
  const context = await requireOrganizationById(owner.organizationId);
  const venue = context.organization.venues.find((v) => v.id === venueId);
  return venue ? { context, venue } : null;
};

/** The draft settings with file URLs resolved. Missing rows read as defaults. */
export const getVenueDraft = cache(async (venueId: string) => {
  const settings = await db.venueSettings.findUnique({ where: { venueId } });
  const menu = menuItemsSchema.safeParse(settings?.menuItems);
  const items = menu.success ? menu.data : [];
  const features = featuresSchema.partial().parse(settings?.guestFeatures ?? {});
  const assetIds = [
    ...items.map((item) => item.photoId),
    settings?.logoWhiteAssetId,
    settings?.logoAssetId,
    settings?.bannerAssetId,
    settings?.menuPdfPlAssetId,
    settings?.menuPdfEnAssetId,
    settings?.menuPdfRuAssetId,
    settings?.menuPdfUkAssetId,
    settings?.menuPdfArAssetId,
  ].filter((id): id is string => Boolean(id));
  const rows = await db.asset.findMany({
    where: { id: { in: assetIds }, venueId },
    select: {
      id: true,
      storagePath: true,
      contentType: true,
      width: true,
      height: true,
      byteSize: true,
    },
  });
  const assets = new Map(rows.map((row) => [row.id, { ...row, url: publicUrl(row.storagePath) }]));
  const asset = (id: string | null | undefined) => (id ? (assets.get(id) ?? null) : null);

  const preset = (
    Object.hasOwn(themePresets, settings?.themePreset ?? "") ? settings!.themePreset : "default"
  ) as ThemePreset;
  const menuPdf = Object.fromEntries(
    menuLanguages.map((language) => [
      language,
      asset(
        {
          pl: settings?.menuPdfPlAssetId,
          en: settings?.menuPdfEnAssetId,
          ru: settings?.menuPdfRuAssetId,
          uk: settings?.menuPdfUkAssetId,
          ar: settings?.menuPdfArAssetId,
        }[language],
      ),
    ]),
  ) as Record<MenuLanguage, ReturnType<typeof asset>>;

  return {
    features: {
      menu: true,
      loyalty: true,
      wifi: true,
      feedback: true,
      reviews: true,
      instagram: true,
      ...features,
    },
    menuItems: items.map((item) => ({ ...item, photo: asset(item.photoId) })),
    bannerMode: settings?.bannerMode === "cutout" ? ("cutout" as const) : ("full" as const),
    instagram: settings?.instagramHandle ?? "",
    wifiUrl: settings?.wifiUrl ?? "",
    address: settings?.address ?? "",
    mapUrl: settings?.mapUrl ?? "",
    colors: colorsSchema.catch({}).parse(settings?.colors),
    walletLocation: pinSchema.safeParse(settings?.walletLocation).data,
    logoWhite: asset(settings?.logoWhiteAssetId),
    logo: asset(settings?.logoAssetId),
    banner: asset(settings?.bannerAssetId),
    themePreset: preset,
    font: settings?.font ?? null,
    wifi:
      settings?.wifiSsid && settings.wifiSecurity
        ? {
            ssid: settings.wifiSsid,
            security: settings.wifiSecurity,
            hidden: settings.wifiHidden,
            hasPassword: Boolean(settings.wifiPasswordEncrypted),
          }
        : null,
    reviewUrl: settings?.reviewUrl ?? "",
    menuPdf,
    updatedAt: settings?.updatedAt ?? null,
  };
});

export type VenueDraft = Awaited<ReturnType<typeof getVenueDraft>>;

/** The saved Wi-Fi password, for the test QR. Only call after requireVenue. */
export const getWifiPassword = async (venueId: string) => {
  const settings = await db.venueSettings.findUnique({
    where: { venueId },
    select: { wifiPasswordEncrypted: true },
  });
  return settings?.wifiPasswordEncrypted
    ? decryptSecret(settings.wifiPasswordEncrypted, venueId)
    : "";
};

/** What's set up, for the overview checklist and the phone preview. */
export const draftChecklist = (draft: VenueDraft) => {
  return {
    banner: Boolean(draft.banner),
    logo: Boolean(draft.logo),
    wifi: Boolean(draft.wifi || draft.wifiUrl),
    reviews: Boolean(draft.reviewUrl),
    menu: draft.menuItems.length > 0 || Object.values(draft.menuPdf).some(Boolean),
  };
};
