"use server";

import { audit } from "@/merchant/audit";
import { requireOrganizationById, requirePlatformAdmin } from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { issueInvitation } from "@/merchant/invitations";
import {
  firstIssue,
  merchantFormSchema,
  venueFormSchema,
  type VenueValues,
  type ActionResult,
  type MerchantValues,
} from "@/merchant/forms";
import { slugify, venueSlugSchema } from "@/merchant/validation";
import { refreshDashboard } from "@/merchant/refresh";

/** A web name made from the merchant's name, with -2, -3… when it's taken or reserved (e.g. "team"). */
const freeSlug = async (name: string, taken: (slug: string) => Promise<boolean>) => {
  const base = slugify(name);
  for (let attempt = 1; attempt < 100; attempt++) {
    const candidate = attempt === 1 ? base : `${base.slice(0, 28)}-${attempt}`;
    if (venueSlugSchema.safeParse(candidate).success && !(await taken(candidate))) return candidate;
  }
  throw new Error("No free web name");
};

/**
 * PapuPay onboards each merchant: one name gives the merchant, its first venue
 * and both web names; then the owner gets an invitation. The venue can be
 * renamed later in Branding.
 */
export const createOrganization = async (values: MerchantValues): Promise<ActionResult> => {
  const admin = await requirePlatformAdmin();
  const parsed = merchantFormSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { organizationName: name, ownerEmail, locale } = parsed.data;

  const organizationSlug = await freeSlug(
    name,
    async (slug) => (await db.organization.count({ where: { slug } })) > 0,
  );
  const venueSlug = await freeSlug(
    name,
    async (slug) => (await db.venue.count({ where: { slug } })) > 0,
  );

  const organization = await db.$transaction(async (tx) => {
    const created = await tx.organization.create({ data: { name, slug: organizationSlug } });
    const venue = await tx.venue.create({
      data: { organizationId: created.id, name, slug: venueSlug },
    });
    await audit(
      {
        action: "organization.created",
        actorId: admin.id,
        organizationId: created.id,
        targetType: "organization",
        targetId: created.id,
      },
      tx,
    );
    await audit(
      {
        action: "venue.created",
        actorId: admin.id,
        organizationId: created.id,
        targetType: "venue",
        targetId: venue.id,
        metadata: { slug: venueSlug },
      },
      tx,
    );
    return created;
  });

  try {
    await issueInvitation({
      organizationId: organization.id,
      organizationName: name,
      email: ownerEmail,
      role: "OWNER",
      locale,
      invitedById: admin.id,
    });
  } catch (error) {
    console.error("Owner invitation failed", error instanceof Error ? error.message : error);
    refreshDashboard();
    return { ok: false, error: "send" };
  }
  refreshDashboard();
  return { ok: true };
};

/** Give each location a permanent, organization-prefixed address and its own draft. */
export const createVenue = async (
  organizationId: string,
  values: VenueValues,
): Promise<ActionResult> => {
  const { organization, user } = await requireOrganizationById(
    organizationId,
    (role) => role === "OWNER",
  );
  const parsed = venueFormSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  const { name } = parsed.data;
  const slug = await freeSlug(
    `${organization.slug.slice(0, 15)}-${name}`,
    async (slug) => (await db.venue.count({ where: { slug } })) > 0,
  );
  await db.$transaction(async (tx) => {
    const venue = await tx.venue.create({ data: { organizationId: organization.id, name, slug } });
    await audit(
      {
        action: "venue.created",
        actorId: user.id,
        organizationId: organization.id,
        targetType: "venue",
        targetId: venue.id,
        metadata: { slug },
      },
      tx,
    );
  });
  refreshDashboard();
  return { ok: true };
};
