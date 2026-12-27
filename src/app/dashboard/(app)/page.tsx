import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Store } from "lucide-react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Notice, PageHeading, pickMessage } from "@/components/dashboard/form";
import { AddMerchantDrawer } from "@/components/dashboard/form-drawers";
import { MerchantSearch } from "@/components/dashboard/merchant-search";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createGoogleWalletSigner } from "@/guest-api/google-wallet";
import { requireUser } from "@/merchant/auth/session";
import { db } from "@/merchant/db";
import {
  getDashboardDictionary,
  type DashboardDictionary,
  type DashboardLocale,
} from "@/merchant/i18n";
import { intlLocale } from "@/merchant/i18n/config";
import { paths, withQuery } from "@/merchant/paths";

const pageSize = 20;

/**
 * /dashboard is home. For the PapuPay team it's the merchant list. Café members
 * go straight to their merchant, or choose when they belong to several.
 */
const DashboardHomePage = ({ searchParams }: PageProps<"/dashboard">) => {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
};

export default DashboardHomePage;

const Home = async ({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) => {
  const user = await requireUser();
  const { locale, t } = await getDashboardDictionary();

  if (user.isPlatformAdmin) return <Merchants locale={locale} t={t} query={await searchParams} />;
  if (user.memberships.length === 1) {
    const member = user.memberships[0];
    const org = member.organization;
    if (member.role === "STAFF") {
      const venues = await db.venue.findMany({
        where: { organizationId: org.id, ...(member.venueId ? { id: member.venueId } : {}) },
        select: { slug: true },
        take: 2,
      });
      if (venues.length === 1) redirect(paths.venue(org.slug, venues[0].slug, "counter"));
    }
    redirect(paths.organization(org.slug));
  }

  return (
    <ContentArea>
      {user.memberships.length === 0 ? (
        <PageHeading title={t.home.noMerchantTitle} body={t.home.noMerchantBody} />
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
                    <span className="block text-sm font-normal text-muted-foreground">
                      {t.roles[m.role].name}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </ContentArea>
  );
};

interface MerchantsProps {
  locale: DashboardLocale;
  t: DashboardDictionary;
  query: Record<string, string | string[] | undefined>;
}

const Merchants = async ({ locale, t, query }: MerchantsProps) => {
  const copy = t.admin;
  const googleProblems = createGoogleWalletSigner(process.env).configurationProblems();
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const page = Math.max(
    1,
    Number.parseInt(typeof query.page === "string" ? query.page : "1", 10) || 1,
  );
  const where = search ? { name: { contains: search, mode: "insensitive" as const } } : {};
  const [total, merchants] = await Promise.all([
    db.organization.count({ where }),
    db.organization.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        venues: { select: { status: true } },
        _count: {
          select: {
            memberships: true,
            invitations: { where: { acceptedAt: null, revokedAt: null } },
          },
        },
      },
      orderBy: { name: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const date = new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const notice = pickMessage(copy.notices, query.notice);
  const error = pickMessage(copy.errors, query.error);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <ContentArea>
      <PageHeading title={copy.title} body={copy.body} />
      {googleProblems.length > 0 && (
        <details className="mb-5 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            Google Wallet · {copy.walletSetup}
          </summary>
          <ul className="mt-2 grid gap-1 break-all font-mono text-xs">
            {googleProblems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          <a
            className="mt-2 inline-block text-leaf underline"
            href="https://pay.google.com/business/console/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Pay &amp; Wallet Console ↗
          </a>
        </details>
      )}

      {notice || error ? (
        <div className="mb-6">
          <Notice tone={error ? "error" : "success"}>{error ?? notice}</Notice>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1">
          <MerchantSearch
            initial={search}
            label={copy.searchLabel}
            placeholder={copy.searchPlaceholder}
          />
        </div>
        <AddMerchantDrawer />
      </div>

      {total === 0 && !search ? (
        <EmptyState icon={Store} title={copy.emptyTitle} body={copy.listEmpty} />
      ) : (
        <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card">
          {merchants.length === 0 ? (
            <p className="px-5 py-10 text-center text-muted-foreground">{copy.noResults(search)}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-5 text-xs tracking-wide uppercase">
                    {copy.columns.merchant}
                  </TableHead>
                  <TableHead className="text-xs tracking-wide uppercase">
                    {copy.columns.venues}
                  </TableHead>
                  <TableHead className="hidden text-xs tracking-wide uppercase sm:table-cell">
                    {copy.columns.team}
                  </TableHead>
                  <TableHead className="hidden text-xs tracking-wide uppercase sm:table-cell">
                    {copy.columns.invitations}
                  </TableHead>
                  <TableHead className="hidden text-xs tracking-wide uppercase md:table-cell">
                    {copy.columns.created}
                  </TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {merchants.map((merchant) => {
                  const live = merchant.venues.filter((venue) => venue.status === "LIVE").length;
                  return (
                    <TableRow key={merchant.id} className="group relative">
                      <TableCell className="max-w-0 px-5 py-3.5">
                        {/* The whole row opens the merchant; the link covers it. */}
                        <Link
                          href={paths.organization(merchant.slug)}
                          aria-label={copy.open(merchant.name)}
                          className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-leaf/30 focus-visible:ring-inset"
                        />
                        <p className="truncate font-semibold">{merchant.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          /dashboard/{merchant.slug}
                        </p>
                      </TableCell>
                      <TableCell className="py-3.5 text-sm">
                        {merchant.venues.length}
                        {live ? (
                          <span className="ml-1.5 text-xs font-semibold text-leaf-soft">
                            ({copy.live(live)})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden py-3.5 text-sm sm:table-cell">
                        {merchant._count.memberships}
                      </TableCell>
                      <TableCell className="hidden py-3.5 text-sm sm:table-cell">
                        {merchant._count.invitations}
                      </TableCell>
                      <TableCell className="hidden py-3.5 text-sm text-muted-foreground md:table-cell">
                        {date.format(merchant.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 pr-4 text-right">
                        <ArrowRight
                          aria-hidden="true"
                          className="ml-auto size-4 text-leaf/40 group-hover:text-leaf"
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {total > pageSize ? (
        <nav
          aria-label={copy.showing(from, to, total)}
          className="mt-4 flex items-center justify-between gap-3 text-sm"
        >
          <span className="text-muted-foreground">{copy.showing(from, to, total)}</span>
          <span className="flex gap-2">
            {page > 1 ? (
              <Button asChild variant="outline" size="sm" className="h-9 px-3">
                <Link
                  href={withQuery(paths.home(), { q: search || undefined, page: String(page - 1) })}
                >
                  {copy.previous}
                </Link>
              </Button>
            ) : null}
            {to < total ? (
              <Button asChild variant="outline" size="sm" className="h-9 px-3">
                <Link
                  href={withQuery(paths.home(), { q: search || undefined, page: String(page + 1) })}
                >
                  {copy.next}
                </Link>
              </Button>
            ) : null}
          </span>
        </nav>
      ) : null}
    </ContentArea>
  );
};
