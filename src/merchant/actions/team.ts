"use server";

import { audit } from "@/merchant/audit";
import {
  canManageTeam,
  canManageMember,
  invitableRoles,
  requireOrganizationById,
} from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import type { ActionResult } from "@/merchant/forms";
import { idSchema, roleSchema } from "@/merchant/validation";
import { refreshDashboard } from "@/merchant/refresh";

/** A member of the organisation that the signed-in user may manage. */
const manageableMember = async (organizationId: string, membershipId: string) => {
  const context = await requireOrganizationById(organizationId, canManageTeam);
  const id = idSchema.safeParse(membershipId);
  if (!id.success) return { context, error: "invalid" as const };
  const member = await db.membership.findFirst({
    where: { id: id.data, organizationId: context.organization.id },
    select: {
      id: true,
      role: true,
      venueId: true,
      userId: true,
      user: { select: { email: true } },
    },
  });
  if (!member) return { context, error: "invalid" as const };
  if (member.userId === context.user.id) return { context, error: "self" as const };
  if (!canManageMember(context.role, member.role)) return { context, error: "forbidden" as const };
  return { context, member };
};

/** An organisation always keeps at least one owner. */
const isLastOwner = async (organizationId: string, role: string) => {
  if (role !== "OWNER") return false;
  return (await db.membership.count({ where: { organizationId, role: "OWNER" } })) <= 1;
};

export const changeMemberRole = async (
  organizationId: string,
  membershipId: string,
  role: string,
): Promise<ActionResult> => {
  const found = await manageableMember(organizationId, membershipId);
  if (!found.member) return { ok: false, error: found.error };
  const { context, member } = found;
  const next = roleSchema.safeParse(role);
  if (!next.success || !invitableRoles(context.role).includes(next.data))
    return { ok: false, error: "forbidden" };
  if (next.data === member.role) return { ok: true };
  if (await isLastOwner(context.organization.id, member.role))
    return { ok: false, error: "last-owner" };

  await db.$transaction(async (tx) => {
    await tx.membership.update({
      where: { id: member.id, role: member.role },
      data: { role: next.data, ...(next.data === "OWNER" ? { venueId: null } : {}) },
    });
    await audit(
      {
        action: "member.role_changed",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "membership",
        targetId: member.id,
        metadata: { email: member.user.email, from: member.role, to: next.data },
      },
      tx,
    );
  });
  refreshDashboard();
  return { ok: true };
};

export const removeMember = async (
  organizationId: string,
  membershipId: string,
): Promise<ActionResult> => {
  const found = await manageableMember(organizationId, membershipId);
  if (!found.member) return { ok: false, error: found.error };
  const { context, member } = found;
  if (await isLastOwner(context.organization.id, member.role))
    return { ok: false, error: "last-owner" };

  await db.$transaction(async (tx) => {
    await tx.membership.delete({ where: { id: member.id, role: member.role } });
    await audit(
      {
        action: "member.removed",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "membership",
        targetId: member.id,
        metadata: { email: member.user.email, role: member.role },
      },
      tx,
    );
  });
  refreshDashboard();
  return { ok: true };
};

export const changeMemberVenue = async (
  organizationId: string,
  membershipId: string,
  venueId: string | null,
): Promise<ActionResult> => {
  const found = await manageableMember(organizationId, membershipId);
  if (!found.member) return { ok: false, error: found.error };
  const { context, member } = found;
  if (
    member.role === "OWNER" ||
    (venueId !== null && !context.organization.venues.some((venue) => venue.id === venueId))
  )
    return { ok: false, error: "forbidden" };
  if (member.venueId === venueId) return { ok: true };
  await db.$transaction(async (tx) => {
    await tx.membership.update({
      where: { id: member.id, role: member.role, venueId: member.venueId },
      data: { venueId },
    });
    await audit(
      {
        action: "member.venue_changed",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "membership",
        targetId: member.id,
        metadata: { from: member.venueId, to: venueId },
      },
      tx,
    );
  });
  refreshDashboard();
  return { ok: true };
};
