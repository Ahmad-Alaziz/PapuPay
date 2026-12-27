import { Suspense } from "react";
import { Users } from "lucide-react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageHeading } from "@/components/dashboard/form";
import { InviteMemberDrawer } from "@/components/dashboard/form-drawers";
import { TeamRowActions } from "@/components/dashboard/team-row-actions";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  canManageTeam,
  canManageMember,
  invitableRoles,
  requireOrganization,
} from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { getDashboardDictionary } from "@/merchant/i18n";
import { intlLocale } from "@/merchant/i18n/config";
import { cn } from "@/lib/utils";

const TeamPage = (props: PageProps<"/dashboard/[org]/team">) => {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Team {...props} />
    </Suspense>
  );
};

export default TeamPage;

/** Outside the component: reading the clock isn't part of rendering. */
const hasExpired = (expiresAt: Date) => {
  return expiresAt.getTime() <= Date.now();
};

const statusStyle = {
  active: "bg-secondary text-leaf",
  invited: "bg-peach text-papaya-ink",
  expired: "bg-leaf/[0.07] text-leaf/60",
} as const;

const Team = async ({ params }: PageProps<"/dashboard/[org]/team">) => {
  const context = await requireOrganization((await params).org, canManageTeam);
  const organizationId = context.organization.id;
  const [{ locale, t }, members, invitations] = await Promise.all([
    getDashboardDictionary(),
    db.membership.findMany({
      where: { organizationId },
      select: {
        id: true,
        role: true,
        venueId: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true } },
      },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    db.invitation.findMany({
      where: { organizationId, acceptedAt: null, revokedAt: null },
      select: {
        id: true,
        email: true,
        role: true,
        venueId: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const copy = t.team;
  const date = new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const assignable = invitableRoles(context.role);
  const roleOptions = assignable.map((role) => ({ value: role, label: t.roles[role].name }));
  const memberEmails = new Set(members.map((member) => member.user.email));

  const venueOptions = context.organization.venues.map(({ id, name }) => ({
    value: id,
    label: name,
  }));
  const scopeLabel = (venueId: string | null) =>
    venueId === null
      ? copy.allVenues
      : venueOptions.find((option) => option.value === venueId)?.label;

  const rows = [
    ...members.map((member) => ({
      key: member.id,
      email: member.user.email,
      name: member.user.name,
      role: member.role,
      scope: scopeLabel(member.venueId),
      status: "active" as const,
      detail: copy.joinedOn(date.format(member.createdAt)),
      self: member.user.id === context.user.id,
      actions:
        member.user.id !== context.user.id && canManageMember(context.role, member.role) ? (
          <TeamRowActions
            kind="member"
            organizationId={organizationId}
            membershipId={member.id}
            role={member.role}
            roles={roleOptions}
            venues={venueOptions}
            venueId={member.venueId}
            who={member.user.email}
          />
        ) : null,
    })),
    ...invitations
      .filter((invitation) => !memberEmails.has(invitation.email))
      .map((invitation) => {
        const expired = hasExpired(invitation.expiresAt);
        return {
          key: invitation.id,
          email: invitation.email,
          name: null,
          role: invitation.role,
          scope: scopeLabel(invitation.venueId),
          status: expired ? ("expired" as const) : ("invited" as const),
          detail: expired
            ? copy.expiredOn(date.format(invitation.expiresAt))
            : copy.expiresOn(date.format(invitation.expiresAt)),
          self: false,
          actions: canManageMember(context.role, invitation.role) ? (
            <TeamRowActions
              kind="invitation"
              organizationId={organizationId}
              invitationId={invitation.id}
              who={invitation.email}
            />
          ) : null,
        };
      }),
  ];

  const inviteDrawer = (
    <InviteMemberDrawer
      organizationId={organizationId}
      roles={roleOptions}
      venues={venueOptions}
      roleHelp={assignable.map((role) => ({ role: t.roles[role].name, body: t.roles[role].body }))}
      defaultLocale={locale}
    />
  );

  return (
    <ContentArea>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="[&>header]:mb-0">
          <PageHeading eyebrow={context.organization.name} title={copy.title} />
        </div>
        {rows.length > 0 ? inviteDrawer : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={copy.emptyTitle}
          body={copy.emptyBody}
          action={inviteDrawer}
        />
      ) : (
        <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-5 text-xs tracking-wide uppercase">
                  {copy.columns.member}
                </TableHead>
                <TableHead className="hidden text-xs tracking-wide uppercase sm:table-cell">
                  {copy.columns.role}
                </TableHead>
                <TableHead className="text-xs tracking-wide uppercase">
                  {copy.columns.status}
                </TableHead>
                <TableHead className="w-12 pr-4 sm:w-40">
                  <span className="sr-only">{copy.columns.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell className="max-w-0 px-5 py-3.5">
                    <p className="truncate font-semibold">
                      {row.name ?? row.email}
                      {row.self ? (
                        <Badge
                          variant="outline"
                          className="ml-2 align-middle text-[0.65rem] tracking-wide uppercase"
                        >
                          {copy.you}
                        </Badge>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="sm:hidden">{t.roles[row.role].name} · </span>
                      {row.name ? `${row.email} · ` : ""}
                      {row.detail}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {copy.accessLabel} · {row.scope}
                    </p>
                  </TableCell>
                  <TableCell className="hidden py-3.5 text-sm sm:table-cell">
                    {t.roles[row.role].name}
                  </TableCell>
                  <TableCell className="py-3.5">
                    <Badge className={cn("rounded-full font-semibold", statusStyle[row.status])}>
                      {copy.status[row.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-2 pr-4 text-right">{row.actions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </ContentArea>
  );
};
