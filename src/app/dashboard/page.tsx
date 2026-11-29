import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { DashboardFrame, DashboardFrameFallback } from "@/components/dashboard/dashboard-frame";
import { Field, Notice, PageHeading, Panel, SelectField, pickMessage } from "@/components/dashboard/form";
import { Button } from "@/components/ui/button";
import { localeNames, locales } from "@/i18n/config";
import { createOrganization } from "@/merchant/actions/admin";
import { requireUser, type CurrentUser } from "@/merchant/auth/session";
import { db } from "@/merchant/db";
import { getDashboardDictionary, type DashboardDictionary } from "@/merchant/i18n";
import type { Locale } from "@/i18n/config";
import { paths } from "@/merchant/paths";

/**
 * /dashboard is home. For the PapuPay team it's the list of merchants. For
 * café people it's their café, or a list when they belong to several.
 */
export default function DashboardHomePage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardFrameFallback />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const user = await requireUser();
  const { locale, t } = await getDashboardDictionary();

  if (user.isPlatformAdmin) {
    return <Merchants user={user} locale={locale} t={t} query={await searchParams} />;
  }
  if (user.memberships.length === 1) redirect(paths.organization(user.memberships[0].organization.slug));

  return (
    <DashboardFrame locale={locale} t={t} user={user} context={null} current="overview">
      {user.memberships.length === 0 ? (
        <PageHeading title={t.home.noOrganizationTitle} body={t.home.noOrganizationBody} />
      ) : (
        <>
          <PageHeading title={t.home.chooseTitle} />
          <ul className="grid gap-3">
            {user.memberships.map((m) => (
              <li key={m.organization.id}>
                <Link
                  href={paths.organization(m.organization.slug)}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 font-semibold hover:border-leaf"
                >
                  <span>
                    {m.organization.name}
                    <span className="block text-sm font-normal text-muted-foreground">{t.roles[m.role].name}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardFrame>
  );
}

async function Merchants({
  user,
  locale,
  t,
  query,
}: {
  user: CurrentUser;
  locale: Locale;
  t: DashboardDictionary;
  query: Record<string, string | string[] | undefined>;
}) {
  const organizations = await db.organization.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      venues: { select: { slug: true }, orderBy: { createdAt: "asc" } },
      _count: { select: { memberships: true } },
      invitations: { where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const notice = pickMessage(t.admin.notices, query.notice);
  const error = pickMessage(t.admin.errors, query.error);

  return (
    <DashboardFrame locale={locale} t={t} user={user} context={null} current="admin">
      <PageHeading title={t.admin.title} body={t.admin.body} />

      {notice || error ? (
        <div className="mb-6">
          <Notice tone={error ? "error" : "success"}>{error ?? notice}</Notice>
        </div>
      ) : null}

      <Panel id="organizations-title" title={t.admin.listTitle}>
        {organizations.length === 0 ? (
          <p className="text-muted-foreground">{t.admin.listEmpty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {organizations.map((organization) => (
              <li
                key={organization.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{organization.name}</p>
                  <p className="text-sm text-muted-foreground">
                    /dashboard/{organization.slug} · {t.admin.venues} {organization.venues.length} · {t.admin.members}{" "}
                    {organization._count.memberships} · {t.admin.pendingInvites} {organization.invitations.length}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="h-9 px-3">
                  <Link href={paths.organization(organization.slug)}>
                    {t.admin.open}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="create-title" title={t.admin.createTitle} className="mt-6">
        <form action={createOrganization} className="grid gap-5 sm:grid-cols-2">
          <Field
            id="organization-name"
            name="organizationName"
            label={t.admin.organizationName}
            hint={t.admin.organizationHint}
            required
            minLength={2}
            maxLength={80}
          />
          <Field
            id="organization-slug"
            name="organizationSlug"
            label={t.admin.organizationSlug}
            hint={t.admin.organizationSlugHint}
            pattern="[a-z0-9][a-z0-9\-]{1,30}[a-z0-9]"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Field
            id="venue-name"
            name="venueName"
            label={t.admin.venueName}
            hint={t.admin.venueNameHint}
            required
            minLength={2}
            maxLength={80}
          />
          <Field
            id="venue-slug"
            name="venueSlug"
            label={t.admin.venueSlug}
            hint={t.admin.venueSlugHint}
            required
            pattern="[a-z0-9][a-z0-9\-]{1,30}[a-z0-9]"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Field id="owner-email" name="ownerEmail" type="email" label={t.admin.ownerEmail} autoComplete="off" required />
          <SelectField
            id="owner-locale"
            name="locale"
            label={t.admin.ownerLanguage}
            defaultValue="pl"
            options={locales.map((code) => ({ value: code, label: localeNames[code] }))}
          />
          <div className="sm:col-span-2">
            <Button type="submit" size="lg">
              {t.admin.submit}
            </Button>
          </div>
        </form>
      </Panel>
    </DashboardFrame>
  );
}
