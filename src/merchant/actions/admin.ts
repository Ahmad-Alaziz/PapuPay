"use server";

import { redirect } from "next/navigation";
import { audit } from "@/merchant/audit";
import { requirePlatformAdmin } from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { issueInvitation } from "@/merchant/invitations";
import { createOrganizationSchema, slugify } from "@/merchant/validation";

/** The typed web name, or one made from the name with -2, -3… if it's taken. */
async function organizationSlugFor(name: string, typed: string | undefined) {
  if (typed) return (await db.organization.count({ where: { slug: typed } })) ? null : typed;
  const base = slugify(name);
  for (let attempt = 1; attempt < 50; attempt++) {
    const candidate = attempt === 1 ? base : `${base.slice(0, 29)}-${attempt}`;
    if (!(await db.organization.count({ where: { slug: candidate } }))) return candidate;
  }
  return null;
}

/**
 * PapuPay onboards each client: create the organisation and its first venue,
 * then email the owner an invitation.
 */
export async function createOrganization(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const parsed = createOrganizationSchema.safeParse({
    organizationName: formData.get("organizationName"),
    organizationSlug: (formData.get("organizationSlug") as string | null)?.trim() || undefined,
    venueName: formData.get("venueName"),
    venueSlug: formData.get("venueSlug"),
    ownerEmail: formData.get("ownerEmail"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) redirect("/dashboard?error=invalid");
  const { organizationName, venueName, venueSlug, ownerEmail, locale } = parsed.data;

  const organizationSlug = await organizationSlugFor(organizationName, parsed.data.organizationSlug);
  if (!organizationSlug) redirect("/dashboard?error=organization-slug-taken");
  if (await db.venue.findUnique({ where: { slug: venueSlug }, select: { id: true } })) {
    redirect("/dashboard?error=slug-taken");
  }

  const organization = await db.$transaction(async (tx) => {
    const created = await tx.organization.create({ data: { name: organizationName, slug: organizationSlug } });
    const venue = await tx.venue.create({
      data: { organizationId: created.id, name: venueName, slug: venueSlug },
    });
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
      organizationName,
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
