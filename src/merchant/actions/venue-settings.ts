"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { audit } from "@/merchant/audit";
import { db } from "@/merchant/db";
import { encryptSecret } from "@/merchant/secrets";
import {
  createSignedUpload,
  deleteStoredObject,
  matchesSignature,
  publicUrl,
  readFileStart,
  storedObject,
} from "@/merchant/storage";
import {
  brandingSchema,
  firstIssue,
  reviewsSchema,
  wifiSchema,
  type ActionResult,
  type BrandingValues,
  type ReviewsValues,
  type WifiValues,
} from "@/merchant/forms";
import {
  extensionFor,
  menuLanguages,
  uploadRules,
  validMapLink,
  validReviewLink,
  type MenuLanguage,
  type UploadKind,
} from "@/merchant/venue-rules";
import { requireVenueById } from "@/merchant/venues";
import {
  guestOptionsSchema,
  menuItemsSchema,
  type GuestOptions,
  type MenuEntry,
} from "@/merchant/guest-options";
import { instagramHandle } from "@/merchant/instagram";
import { refreshDashboard } from "@/merchant/refresh";

type SettingsColumns = Omit<Prisma.VenueSettingsUncheckedCreateInput, "venueId" | "updatedAt">;

/** Saves draft fields and records who changed which ones. */
const saveDraft = async (
  venueId: string,
  organizationId: string,
  actorId: string,
  /** Audit action, e.g. "venue.wifi_updated". */
  action: string,
  data: SettingsColumns,
  extra?: (tx: Prisma.TransactionClient) => Promise<unknown>,
) => {
  await db.$transaction(async (tx) => {
    await tx.venueSettings.upsert({
      where: { venueId },
      create: { venueId, ...data, updatedById: actorId },
      update: { ...data, updatedById: actorId },
    });
    await extra?.(tx);
    await audit(
      {
        action,
        actorId,
        organizationId,
        targetType: "venue",
        targetId: venueId,
        metadata: { fields: Object.keys(data) },
      },
      tx,
    );
  });
};

const forbidden = { ok: false, error: "forbidden" } as const satisfies ActionResult;

// The settings forms call these directly and stay on the page: success
// refreshes the server-rendered parts (the phone preview, the checklist)
// without a full reload, and errors come back to show under the right field.

export const saveBranding = async (
  venueId: string,
  values: BrandingValues,
): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const parsed = brandingSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { venueName, address, mapUrl, themePreset, font, colors } = parsed.data;
  const previous = await db.venueSettings.findUnique({
    where: { venueId },
    select: { address: true, mapUrl: true },
  });
  const moved = (previous?.address ?? "") !== address || (previous?.mapUrl ?? "") !== mapUrl;
  const { context, venue } = access;

  await saveDraft(
    venue.id,
    context.organization.id,
    context.user.id,
    "venue.branding_updated",
    {
      address: address || null,
      mapUrl: mapUrl ? validMapLink(mapUrl) : null,
      colors,
      ...(moved ? { walletLocation: Prisma.DbNull } : {}),
      themePreset,
      font: font && font !== "theme" ? font : null,
    },
    (tx) => tx.venue.update({ where: { id: venue.id }, data: { name: venueName } }),
  );
  refreshDashboard();
  return { ok: true };
};

export const saveWifi = async (venueId: string, values: WifiValues): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const { context, venue } = access;

  // An empty password keeps the saved one, so managers don't have to retype it.
  const current = await db.venueSettings.findUnique({
    where: { venueId: venue.id },
    select: { wifiPasswordEncrypted: true, wifiSecurity: true },
  });
  const savedSecurity = current?.wifiPasswordEncrypted ? (current.wifiSecurity ?? null) : null;
  const parsed = wifiSchema(savedSecurity).safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { ssid, security, password } = parsed.data;
  const keepPassword = !password && security !== "NOPASS" && savedSecurity === security;

  await saveDraft(venue.id, context.organization.id, context.user.id, "venue.wifi_updated", {
    wifiSsid: ssid,
    wifiSecurity: security,
    // Hidden networks aren't offered: guests' phones can't see them in the list anyway.
    wifiHidden: false,
    wifiPasswordEncrypted:
      security === "NOPASS"
        ? null
        : keepPassword
          ? current!.wifiPasswordEncrypted
          : encryptSecret(password, venue.id),
  });
  refreshDashboard();
  return { ok: true };
};

export const clearWifi = async (venueId: string): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const { context, venue } = access;
  await saveDraft(venue.id, context.organization.id, context.user.id, "venue.wifi_updated", {
    wifiSsid: null,
    wifiSecurity: null,
    wifiPasswordEncrypted: null,
    wifiHidden: false,
  });
  refreshDashboard();
  return { ok: true };
};

export const saveReviews = async (
  venueId: string,
  values: ReviewsValues,
): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const parsed = reviewsSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { context, venue } = access;
  const reviewUrl = validReviewLink(parsed.data.reviewUrl);
  await saveDraft(venue.id, context.organization.id, context.user.id, "venue.reviews_updated", {
    reviewUrl,
  });
  refreshDashboard();
  return { ok: true };
};

/** Removes the review link, which hides the review button for guests. */
export const clearReviews = async (venueId: string): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const { context, venue } = access;
  await saveDraft(venue.id, context.organization.id, context.user.id, "venue.reviews_updated", {
    reviewUrl: null,
  });
  refreshDashboard();
  return { ok: true };
};

export const saveGuestOptions = async (
  venueId: string,
  values: GuestOptions,
): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const parsed = guestOptionsSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { features, bannerMode, wifiUrl, instagram } = parsed.data;
  const { context } = access;
  await saveDraft(venueId, context.organization.id, context.user.id, "venue.features_updated", {
    guestFeatures: features,
    instagramHandle: instagramHandle(instagram),
    bannerMode,
    wifiUrl: wifiUrl || null,
  });
  refreshDashboard();
  return { ok: true };
};

export const saveMenuItems = async (
  venueId: string,
  values: MenuEntry[],
): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access) return forbidden;
  const parsed = menuItemsSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const photos = [...new Set(parsed.data.flatMap((item) => (item.photoId ? [item.photoId] : [])))];
  if (
    photos.length &&
    (await db.asset.count({ where: { venueId, kind: "MENU_IMAGE", id: { in: photos } } })) !==
      photos.length
  )
    return forbidden;
  const { context } = access;
  await saveDraft(venueId, context.organization.id, context.user.id, "venue.menu_updated", {
    menuItems: parsed.data,
  });
  refreshDashboard();
  return { ok: true };
};

// File uploads. The browser asks for a signed URL, uploads the file straight
// to Storage, then asks the server to check it and attach it to the draft.

type UploadError = "forbidden" | "type" | "size" | "failed" | "mismatch";
export type UploadResult =
  | { ok: true; asset?: { id: string; url: string; contentType: string; byteSize: number } }
  | { ok: false; error: UploadError };

const uploadKind = z.enum(["LOGO", "LOGO_WHITE", "BANNER", "MENU_PDF", "MENU_IMAGE"]);
const menuLanguage = z.enum(menuLanguages);

const column = (kind: UploadKind, language?: MenuLanguage) => {
  if (kind === "MENU_IMAGE") return null;
  if (kind === "MENU_PDF") {
    return (
      {
        pl: "menuPdfPlAssetId",
        en: "menuPdfEnAssetId",
        ru: "menuPdfRuAssetId",
        uk: "menuPdfUkAssetId",
        ar: "menuPdfArAssetId",
      } as const
    )[language ?? "pl"];
  }
  return (
    { LOGO_WHITE: "logoWhiteAssetId", LOGO: "logoAssetId", BANNER: "bannerAssetId" } as const
  )[kind];
};

const pathPattern = (venueId: string, kind: UploadKind) => {
  return new RegExp(`^venues/${venueId}/${kind.toLowerCase()}/[0-9a-f-]{36}\\.(png|jpg|webp|pdf)$`);
};

export interface PrepareUploadInput {
  venueId: string;
  kind: UploadKind;
  contentType: string;
  size: number;
}

export const prepareUpload = async (
  input: PrepareUploadInput,
): Promise<{ ok: true; uploadUrl: string; path: string } | { ok: false; error: UploadError }> => {
  const access = await requireVenueById(input.venueId);
  const kind = uploadKind.safeParse(input.kind);
  if (!access || !kind.success) return { ok: false, error: "forbidden" };
  const rules = uploadRules[kind.data];
  if (!(rules.types as readonly string[]).includes(input.contentType))
    return { ok: false, error: "type" };
  if (!Number.isSafeInteger(input.size) || input.size <= 0 || input.size > rules.maxBytes) {
    return { ok: false, error: "size" };
  }

  const path = `venues/${access.venue.id}/${kind.data.toLowerCase()}/${randomUUID()}.${extensionFor(input.contentType)}`;
  try {
    return { ok: true, uploadUrl: await createSignedUpload(path), path };
  } catch (error) {
    console.error("Upload signing failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "failed" };
  }
};

export interface ConfirmUploadInput {
  venueId: string;
  kind: UploadKind;
  language?: MenuLanguage;
  path: string;
  width?: number;
  height?: number;
}

export const confirmUpload = async (input: ConfirmUploadInput): Promise<UploadResult> => {
  const access = await requireVenueById(input.venueId);
  const kind = uploadKind.safeParse(input.kind);
  const language = input.kind === "MENU_PDF" ? menuLanguage.safeParse(input.language) : null;
  if (!access || !kind.success || (language && !language.success))
    return { ok: false, error: "forbidden" };
  const { context, venue } = access;
  if (typeof input.path !== "string" || !pathPattern(venue.id, kind.data).test(input.path)) {
    return { ok: false, error: "forbidden" };
  }

  // Trust what Storage recorded and what the file starts with, not the browser.
  const rules = uploadRules[kind.data];
  const stored = await storedObject(input.path);
  if (!stored) return { ok: false, error: "failed" };
  const start = await readFileStart(input.path);
  const valid =
    (rules.types as readonly string[]).includes(stored.contentType) &&
    stored.size > 0 &&
    stored.size <= rules.maxBytes &&
    extensionFor(stored.contentType) === input.path.split(".").at(-1) &&
    start !== null &&
    matchesSignature(start, stored.contentType);
  if (!valid) {
    await deleteStoredObject(input.path);
    return { ok: false, error: "mismatch" };
  }

  const dimension = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 20_000
      ? value
      : null;
  const field = column(kind.data, language?.data);

  const uploaded = await db.$transaction(async (tx) => {
    const asset = await tx.asset.create({
      data: {
        venueId: venue.id,
        kind: kind.data,
        storagePath: input.path,
        contentType: stored.contentType,
        byteSize: stored.size,
        width: dimension(input.width),
        height: dimension(input.height),
        language: language?.data ?? null,
        createdById: context.user.id,
      },
    });
    if (field)
      await tx.venueSettings.upsert({
        where: { venueId: venue.id },
        create: { venueId: venue.id, [field]: asset.id, updatedById: context.user.id },
        update: { [field]: asset.id, updatedById: context.user.id },
      });
    await audit(
      {
        action: "venue.file_uploaded",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "asset",
        targetId: asset.id,
        metadata: { kind: kind.data, language: language?.data ?? null, bytes: stored.size },
      },
      tx,
    );
    return asset;
  });
  if (!field)
    return {
      ok: true,
      asset: {
        id: uploaded.id,
        url: publicUrl(uploaded.storagePath),
        contentType: uploaded.contentType,
        byteSize: uploaded.byteSize,
      },
    };
  refreshDashboard();
  return { ok: true };
};

export interface RemoveUploadInput {
  venueId: string;
  kind: UploadKind;
  language?: MenuLanguage;
}

/** Detaches a file from the draft. The file stays, in case a published release uses it. */
export const removeUpload = async (input: RemoveUploadInput): Promise<UploadResult> => {
  const access = await requireVenueById(input.venueId);
  const kind = uploadKind.safeParse(input.kind);
  const language = input.kind === "MENU_PDF" ? menuLanguage.safeParse(input.language) : null;
  if (!access || !kind.success || (language && !language.success))
    return { ok: false, error: "forbidden" };
  const { context, venue } = access;

  const field = column(kind.data, language?.data);
  if (!field) return forbidden;
  await saveDraft(venue.id, context.organization.id, context.user.id, "venue.file_removed", {
    [field]: null,
  });
  refreshDashboard();
  return { ok: true };
};

/**
 * Shows the venue to guests, or hides it. Saves are live, so this is what
 * keeps a café that's still being set up out of the App Clip and web app.
 */
export const setVenueLive = async (venueId: string, live: boolean): Promise<ActionResult> => {
  const access = await requireVenueById(venueId);
  if (!access || typeof live !== "boolean") return forbidden;
  const { context, venue } = access;
  await db.$transaction([
    db.venue.update({ where: { id: venue.id }, data: { status: live ? "LIVE" : "DRAFT" } }),
    db.auditLog.create({
      data: {
        action: live ? "venue.went_live" : "venue.taken_offline",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "venue",
        targetId: venue.id,
      },
    }),
  ]);
  refreshDashboard();
  return { ok: true };
};
