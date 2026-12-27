import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/merchant/db";
import { requireUser, type CurrentUser } from "./session";

/**
 * Roles, from most to least access:
 * - OWNER: everything, including adding or removing other owners.
 * - MANAGER: all venue settings and publishing; can invite and remove staff.
 * - STAFF: no dashboard settings; signs in only for the counter screen (later).
 * PapuPay platform admins act as an owner in every organisation.
 */
export const canEditSettings = (role: Role) => {
  return role === "OWNER" || role === "MANAGER";
};

/** The team directory and role changes are organization-wide. */
export const canManageTeam = (role: Role, venueId: string | null) =>
  canEditSettings(role) && venueId === null;

export const invitableRoles = (role: Role): Role[] => {
  if (role === "OWNER") return ["OWNER", "MANAGER", "STAFF"];
  if (role === "MANAGER") return ["STAFF"];
  return [];
};

/** Whether `actor` may change or remove a member who currently has `target`. */
export const canManageMember = (actor: Role, target: Role) => {
  return actor === "OWNER" || (actor === "MANAGER" && target === "STAFF");
};

export interface OrganizationContext {
  user: CurrentUser;
  organization: {
    id: string;
    name: string;
    slug: string;
    venues: { id: string; slug: string; name: string; status: "DRAFT" | "LIVE" }[];
  };
  role: Role;
  venueId: string | null;
  /** True when a platform admin is working in an organisation they don't belong to. */
  viaPlatformAdmin: boolean;
}

const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  venues: {
    select: { id: true, slug: true, name: true, status: true },
    orderBy: { createdAt: "asc" },
  },
} as const;

/**
 * The organisation named in the address, with the user's role in it. Members
 * get their own role; platform admins act as owner. Everyone else gets null,
 * so a page can't even confirm the organisation exists.
 */
const loadOrganization = cache(
  async (by: "slug" | "id", value: string): Promise<OrganizationContext | null> => {
    const user = await requireUser();
    const organization = await db.organization.findUnique({
      where: by === "slug" ? { slug: value } : { id: value },
      select: organizationSelect,
    });
    if (!organization) return null;
    const membership = user.memberships.find((m) => m.organization.id === organization.id);
    if (membership) {
      // All venue reads, mutations and Counter actions use this authorized list.
      const { role, venueId } = membership;
      if (venueId !== null)
        organization.venues = organization.venues.filter((venue) => venue.id === venueId);
      return { user, organization, role, venueId, viaPlatformAdmin: false };
    }
    if (user.isPlatformAdmin)
      return { user, organization, role: "OWNER", venueId: null, viaPlatformAdmin: true };
    return null;
  },
);

/** For pages: the organisation in the URL, or a 404 if it doesn't exist or isn't the user's. */
export const requireOrganization = async (
  slug: string,
  check: (role: Role, venueId: string | null) => boolean = () => true,
) => {
  const context = await loadOrganization("slug", slug);
  if (!context) notFound();
  if (!check(context.role, context.venueId)) redirect(`/dashboard/${context.organization.slug}`);
  return context;
};

/** For actions, which receive the organisation's ID in a hidden field. */
export const requireOrganizationById = async (
  id: unknown,
  check: (role: Role, venueId: string | null) => boolean = () => true,
) => {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) redirect("/dashboard");
  const context = await loadOrganization("id", id);
  if (!context || !check(context.role, context.venueId)) redirect("/dashboard");
  return context;
};

export const requirePlatformAdmin = async () => {
  const user = await requireUser();
  if (!user.isPlatformAdmin) redirect("/dashboard");
  return user;
};
