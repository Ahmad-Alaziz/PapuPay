import { Suspense } from "react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { Field, Notice, PageHeading, Panel, SelectField, pickMessage } from "@/components/dashboard/form";
import { TeamRowActions, type TeamRowLabels } from "@/components/dashboard/team-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { inviteMember } from "@/merchant/actions/invitations";
import { canEditSettings, canManageMember, invitableRoles, requireOrganization } from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { getDashboardDictionary } from "@/merchant/i18n";
import { dashboardLocaleNames, dashboardLocales, intlLocale } from "@/merchant/i18n/config";
import { cn } from "@/lib/utils";

export default function TeamPage(props: PageProps<"/dashboard/[org]/team">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Team {...props} />
    </Suspense>
  );
}

/** Outside the component: reading the clock isn't part of rendering. */
function hasExpired(expiresAt: Date) {
  return expiresAt.getTime() <= Date.now();
}

const statusStyle = {
  active: "bg-secondary text-leaf",
  invited: "bg-peach text-papaya-ink",
  expired: "bg-leaf/[0.07] text-leaf/60",
} as const;

async function Team({ params, searchParams }: PageProps<"/dashboard/[org]/team">) {
  const context = await requireOrganization((await params).org, canEditSettings);
  const organizationId = context.organization.id;
  const [{ locale, t }, query, members, invitations] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    db.membership.findMany({
      where: { organizationId },
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, email: true, name: true } } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    db.invitation.findMany({
      where: { organizationId, acceptedAt: null, revokedAt: null },
      select: { id: true, email: true, role: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const copy = t.team;
  const date = new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "short", year: "numeric" });
  const assignable = invitableRoles(context.role);
  const roleOptions = assignable.map((role) => ({ value: role, label: t.roles[role].name }));
  const memberEmails = new Set(members.map((member) => member.user.email));
  const rowLabels = (who: string): TeamRowLabels => ({
    actionsFor: copy.actionsFor(who),
    changeRole: copy.changeRole,
    remove: copy.remove,
    removeTitle: copy.removeTitle(who),
    removeBody: copy.removeBody,
    cancel: copy.cancel,
    resend: copy.resend,
    revoke: copy.revoke,
  });

  const rows = [
    ...members.map((member) => ({
      key: member.id,
      email: member.user.email,
      name: member.user.name,
      role: member.role,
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
            labels={rowLabels(member.user.email)}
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
              labels={rowLabels(invitation.email)}
            />
          ) : null,
        };
      }),
  ];

  const notice = pickMessage(copy.notices, query.notice);
  const error = pickMessage(copy.errors, query.error);

  return (
    <ContentArea>
      <PageHeading eyebrow={context.organization.name} title={copy.title} body={copy.body} />

      {notice || error ? (
        <div className="mb-6">
          <Notice tone={error ? "error" : "success"}>{error ?? notice}</Notice>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-5 text-xs tracking-wide uppercase">{copy.columns.member}</TableHead>
              <TableHead className="hidden text-xs tracking-wide uppercase sm:table-cell">{copy.columns.role}</TableHead>
              <TableHead className="text-xs tracking-wide uppercase">{copy.columns.status}</TableHead>
              <TableHead className="w-12 pr-4">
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
                      <Badge variant="outline" className="ml-2 align-middle text-[0.65rem] tracking-wide uppercase">
                        {copy.you}
                      </Badge>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    <span className="sm:hidden">{t.roles[row.role].name} · </span>
                    {row.name ? `${row.email} · ` : ""}
                    {row.detail}
                  </p>
                </TableCell>
                <TableCell className="hidden py-3.5 text-sm sm:table-cell">{t.roles[row.role].name}</TableCell>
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

      <Panel id="invite-title" title={copy.inviteTitle} description={copy.inviteBody} className="mt-6">
        <form action={inviteMember} className="grid gap-5 sm:grid-cols-2">
          <input type="hidden" name="organizationId" value={organizationId} />
          <Field id="invite-email" name="email" type="email" label={copy.emailLabel} autoComplete="off" required className="sm:col-span-2" />
          <SelectField id="invite-role" name="role" label={copy.columns.role} options={roleOptions} defaultValue={assignable.at(-1)} />
          <SelectField
            id="invite-locale"
            name="locale"
            label={copy.languageLabel}
            defaultValue={locale}
            options={dashboardLocales.map((code) => ({ value: code, label: dashboardLocaleNames[code] }))}
          />
          <ul className="grid gap-1 text-sm text-muted-foreground sm:col-span-2">
            {assignable.map((role) => (
              <li key={role}>
                <span className="font-semibold text-leaf">{t.roles[role].name}:</span> {t.roles[role].body}
              </li>
            ))}
          </ul>
          <div className="sm:col-span-2">
            <Button type="submit" size="lg">
              {copy.inviteSubmit}
            </Button>
          </div>
        </form>
      </Panel>
    </ContentArea>
  );
}
