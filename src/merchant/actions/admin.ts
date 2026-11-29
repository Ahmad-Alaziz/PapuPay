"use server";

import { redirect } from "next/navigation";
import { audit } from "@/merchant/audit";
import { requirePlatformAdmin } from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { issueInvitation } from "@/merchant/invitations";
import { createOrganizationSchema, slugify, venueSlugSchema } from "@/merchant/validation";

/** A web name made from the merchant's name, with -2, -3… when it's taken or reserved (e.g. "team"). */
async function freeSlug(name: string, taken: (slug: string) => Promise<boolean>) {
  const base = slugify(name);
  for (let attempt = 1; attempt < 100; attempt++) {
    const candidate = attempt === 1 ? base : `${base.slice(0, 28)}-${attempt}`;
    if (venueSlugSchema.safeParse(candidate).success && !(await taken(candidate))) return candidate;
  }
  throw new Error("No free web name");
}

/**
 * PapuPay onboards each merchant: one name gives the merchant, its first venue
 * and both web names; then the owner gets an invitation. The venue can be
 * renamed later in Branding.
 */
export async function createOrganization(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const parsed = createOrganizationSchema.safeParse({
    organizationName: formData.get("organizationName"),
    ownerEmail: formData.get("ownerEmail"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) redirect("/dashboard?error=invalid");
  const { organizationName: name, ownerEmail, locale } = parsed.data;

  const organizationSlug = await freeSlug(name, async (slug) => (await db.organization.count({ where: { slug } })) > 0);
  const venueSlug = await freeSlug(name, async (slug) => (await db.venue.count({ where: { slug } })) > 0);

  const organization = await db.$transaction(async (tx) => {
    const created = await tx.organization.create({ data: { name, slug: organizationSlug } });
    const venue = await tx.venue.create({ data: { organizationId: created.id, name, slug: venueSlug } });
    await audit(
      { action: "organization.created", actorId: admin.id, organizationId: created.id, targetType: "organization", targetId: created.id },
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

  let failed = false;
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
    failed = true;
  }
  redirect(failed ? "/dashboard?error=send" : "/dashboard?notice=created");
}
