"use server";

import { redirect } from "next/navigation";
import { audit } from "@/merchant/audit";
import {
  canManageTeam,
  canManageMember,
  invitableRoles,
  requireOrganizationById,
} from "@/merchant/auth/organization";
import { startSession } from "@/merchant/auth/session";
import { hashToken, isWellFormedToken } from "@/merchant/auth/tokens";
import { db } from "@/merchant/db";
import {
  firstIssue,
  invitationFormSchema,
  type ActionResult,
  type InvitationValues,
} from "@/merchant/forms";
import { issueInvitation } from "@/merchant/invitations";
import { paths } from "@/merchant/paths";
import { idSchema } from "@/merchant/validation";
import { refreshDashboard } from "@/merchant/refresh";

// Team actions answer with a result and refresh the team table in place; the
// drawer and row menus show the outcome without leaving the page.

const sendInvitation = async (
  context: Awaited<ReturnType<typeof requireOrganizationById>>,
  invitation: InvitationValues,
): Promise<ActionResult> => {
  const venueId = !invitation.venueId || invitation.venueId === "all" ? null : invitation.venueId;
  if (
    venueId &&
    (invitation.role === "OWNER" ||
      !context.organization.venues.some((venue) => venue.id === venueId))
  )
    return { ok: false, error: "forbidden" };
  try {
    await issueInvitation({
      organizationId: context.organization.id,
      organizationName: context.organization.name,
      email: invitation.email,
      venueId,
      role: invitation.role,
      locale: invitation.locale,
      invitedById: context.user.id,
    });
  } catch (error) {
    console.error("Invitation email failed", error instanceof Error ? error.message : error);
    refreshDashboard();
    return { ok: false, error: "send" };
  }
  refreshDashboard();
  return { ok: true };
};

export const inviteMember = async (
  organizationId: string,
  values: InvitationValues,
): Promise<ActionResult> => {
  const context = await requireOrganizationById(organizationId, canManageTeam);
  const parsed = invitationFormSchema.safeParse(values);
  if (!parsed.success) return firstIssue(parsed.error);
  if (!invitableRoles(context.role).includes(parsed.data.role))
    return { ok: false, error: "forbidden", field: "role" };

  const existing = await db.membership.findFirst({
    where: { organizationId: context.organization.id, user: { email: parsed.data.email } },
    select: { id: true },
  });
  if (existing) return { ok: false, error: "already-member", field: "email" };
  return sendInvitation(context, parsed.data);
};

/** Pending invitation of this organisation that the user may act on. */
const manageableInvitation = async (organizationId: string, invitationId: string) => {
  const context = await requireOrganizationById(organizationId, canManageTeam);
  const id = idSchema.safeParse(invitationId);
  if (!id.success) return { context, error: "invalid" as const };
  const invitation = await db.invitation.findFirst({
    where: {
      id: id.data,
      organizationId: context.organization.id,
      acceptedAt: null,
      revokedAt: null,
    },
    select: { id: true, email: true, role: true, locale: true, venueId: true },
  });
  if (!invitation) return { context, error: "invalid" as const };
  if (!canManageMember(context.role, invitation.role))
    return { context, error: "forbidden" as const };
  return { context, invitation };
};

export const revokeInvitation = async (
  organizationId: string,
  invitationId: string,
): Promise<ActionResult> => {
  const found = await manageableInvitation(organizationId, invitationId);
  if (!found.invitation) return { ok: false, error: found.error };
  const { context, invitation } = found;
  await db.$transaction([
    db.invitation.update({ where: { id: invitation.id }, data: { revokedAt: new Date() } }),
    db.auditLog.create({
      data: {
        action: "invitation.revoked",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "invitation",
        targetId: invitation.id,
        metadata: { email: invitation.email },
      },
    }),
  ]);
  refreshDashboard();
  return { ok: true };
};

/** Sends a fresh invitation (new link, new 7 days) to replace a pending or expired one. */
export const resendInvitation = async (
  organizationId: string,
  invitationId: string,
): Promise<ActionResult> => {
  const found = await manageableInvitation(organizationId, invitationId);
  if (!found.invitation) return { ok: false, error: found.error };
  return sendInvitation(found.context, {
    ...found.invitation,
    venueId: found.invitation.venueId ?? "all",
  });
};

/**
 * Accepting proves the person controls the invited address, so it creates
 * their account if needed, adds the membership and signs them in.
 */
export const acceptInvitation = async (formData: FormData) => {
  const token = formData.get("token");
  if (!isWellFormedToken(token)) redirect("/dashboard/login");

  const result = await db.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!invitation || invitation.revokedAt || invitation.expiresAt.getTime() <= Date.now())
      return null;

    // Guard against the link being used twice at the same moment.
    const claimed = await tx.invitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) return null;

    const user = await tx.user.upsert({
      where: { email: invitation.email },
      create: { email: invitation.email, locale: invitation.locale },
      update: {},
      select: { id: true },
    });
    // Someone who already belongs keeps their current role.
    await tx.membership.upsert({
      where: {
        userId_organizationId: { userId: user.id, organizationId: invitation.organizationId },
      },
      create: {
        userId: user.id,
        organizationId: invitation.organizationId,
        role: invitation.role,
        venueId: invitation.venueId,
      },
      update: {},
    });
    await audit(
      {
        action: "invitation.accepted",
        actorId: user.id,
        organizationId: invitation.organizationId,
        targetType: "invitation",
        targetId: invitation.id,
        metadata: { role: invitation.role, venueId: invitation.venueId },
      },
      tx,
    );
    const { slug } = await tx.organization.findUniqueOrThrow({
      where: { id: invitation.organizationId },
      select: { slug: true },
    });
    return { userId: user.id, organizationSlug: slug };
  });

  // The invitation page explains why it can't be used (accepted, replaced, expired…).
  if (!result) redirect(`/dashboard/invite/${token}`);
  await startSession(result.userId);
  refreshDashboard();
  redirect(paths.organization(result.organizationSlug));
};
