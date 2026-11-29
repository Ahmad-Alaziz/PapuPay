"use server";

import { redirect } from "next/navigation";
import { audit } from "@/merchant/audit";
import {
  canEditSettings,
  canManageMember,
  invitableRoles,
  requireOrganizationById,
} from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { paths, withQuery } from "@/merchant/paths";
import { idSchema, roleSchema } from "@/merchant/validation";

/** Loads a member of the organisation that the signed-in user may manage. */
async function manageableMember(formData: FormData) {
  const context = await requireOrganizationById(formData.get("organizationId"), canEditSettings);
  const page = paths.team(context.organization.slug);
  const id = idSchema.safeParse(formData.get("membershipId"));
  if (!id.success) redirect(withQuery(page, { error: "invalid" }));
  const member = await db.membership.findFirst({
    where: { id: id.data, organizationId: context.organization.id },
    select: { id: true, role: true, userId: true, user: { select: { email: true } } },
  });
  if (!member) redirect(withQuery(page, { error: "invalid" }));
  if (member.userId === context.user.id) redirect(withQuery(page, { error: "self" }));
  if (!canManageMember(context.role, member.role)) redirect(withQuery(page, { error: "forbidden" }));
  return { context, member, page };
}

/** An organisation always keeps at least one owner. */
async function isLastOwner(organizationId: string, role: string) {
  if (role !== "OWNER") return false;
  return (await db.membership.count({ where: { organizationId, role: "OWNER" } })) <= 1;
}

export async function changeMemberRole(formData: FormData) {
  const { context, member, page } = await manageableMember(formData);
  const role = roleSchema.safeParse(formData.get("role"));
  if (!role.success || !invitableRoles(context.role).includes(role.data)) {
    redirect(withQuery(page, { error: "forbidden" }));
  }
  if (role.data === member.role) redirect(page);
  if (await isLastOwner(context.organization.id, member.role)) redirect(withQuery(page, { error: "last-owner" }));

  await db.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: member.id }, data: { role: role.data } });
    await audit(
      {
        action: "member.role_changed",
        actorId: context.user.id,
        organizationId: context.organization.id,
        targetType: "membership",
        targetId: member.id,
        metadata: { email: member.user.email, from: member.role, to: role.data },
      },
      tx,
    );
  });
  redirect(withQuery(page, { notice: "role-changed" }));
}

export async function removeMember(formData: FormData) {
  const { context, member, page } = await manageableMember(formData);
  if (await isLastOwner(context.organization.id, member.role)) redirect(withQuery(page, { error: "last-owner" }));

  await db.$transaction(async (tx) => {
    await tx.membership.delete({ where: { id: member.id } });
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
  redirect(withQuery(page, { notice: "removed" }));
}
