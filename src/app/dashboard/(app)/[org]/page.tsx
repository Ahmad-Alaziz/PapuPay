import { Suspense } from "react";
import Link from "next/link";
import { CircleCheck, CircleDashed, ExternalLink, QrCode, ScanLine } from "lucide-react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { PageHeading, Panel } from "@/components/dashboard/form";
import { VenueLiveSwitch } from "@/components/dashboard/venue-live-switch";
import { canEditSettings, requireOrganization } from "@/merchant/auth/organization";
import { AddVenueDrawer } from "@/components/dashboard/form-drawers";
import { venueActivity } from "@/merchant/venue-activity";
import { getDashboardDictionary } from "@/merchant/i18n";
import { getLoyalty } from "@/merchant/loyalty";
import { db } from "@/merchant/db";
import { billingCopy } from "@/merchant/billing/copy";
import { billingState } from "@/merchant/billing/rules";
import { intlLocale } from "@/merchant/i18n/config";
import { paths } from "@/merchant/paths";
import { draftChecklist, getVenueDraft } from "@/merchant/venues";
import { cn } from "@/lib/utils";

const OrganizationOverviewPage = ({ params }: PageProps<"/dashboard/[org]">) => {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
};

export default OrganizationOverviewPage;

const Overview = async ({ params }: Pick<PageProps<"/dashboard/[org]">, "params">) => {
  const context = await requireOrganization((await params).org);
  const { t, locale } = await getDashboardDictionary();
  const { home } = t;
  const bills =
    context.role === "OWNER"
      ? await db.venueBilling.findMany({
          where: { venueId: { in: context.organization.venues.map((v) => v.id) } },
          select: {
            venueId: true,
            status: true,
            activatedAt: true,
            periodEnd: true,
            cancelAt: true,
            pastDueSince: true,
          },
        })
      : [];
  const now = new Date();
  const billing = billingCopy(locale);
  const venues = canEditSettings(context.role)
    ? await Promise.all(
        context.organization.venues.map(async (venue) => {
          const [draft, loyalty, activity] = await Promise.all([
            getVenueDraft(venue.id),
            getLoyalty(venue.id),
            venueActivity(venue.id),
          ]);
          return {
            ...venue,
            activity,
            subscription:
              context.role === "OWNER"
                ? billingState(
                    bills.find((row) => row.venueId === venue.id) ?? null,
                    venue.slug,
                    now,
                  )
                : null,
            checklist: {
              ...draftChecklist(draft),
              loyalty: Boolean(
                draft.features.loyalty && loyalty?.versions.length && !loyalty.rulesChanged,
              ),
            },
          };
        }),
      )
    : [];
  const checklistLinks = {
    banner: "branding",
    logo: "branding",
    wifi: "wifi",
    reviews: "reviews",
    menu: "menu",
    loyalty: "loyalty",
  } as const;

  return (
    <ContentArea>
      {!canEditSettings(context.role) ? (
        <>
          <PageHeading
            eyebrow={context.organization.name}
            title={home.staffTitle}
            body={home.staffBody}
          />
          <ul className="grid gap-3 sm:grid-cols-2">
            {context.organization.venues.map((venue) => (
              <li key={venue.id}>
                <Link
                  href={paths.venue(context.organization.slug, venue.slug, "counter")}
                  className="flex items-center gap-4 rounded-[1.5rem] bg-papaya px-5 py-4 font-semibold text-leaf outline-none hover:bg-[#ff8a4d] focus-visible:outline-3 focus-visible:outline-leaf"
                >
                  <ScanLine aria-hidden="true" className="size-6 shrink-0" />
                  <span>
                    <span className="block text-lg leading-tight">{t.counter.open}</span>
                    <span className="block text-sm font-medium opacity-80">{venue.name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 flex-1 basis-72 [&>header]:mb-0">
              <PageHeading
                eyebrow={context.organization.name}
                title={home.title}
                body={home.body}
              />
            </div>
            {context.role === "OWNER" && (
              <AddVenueDrawer organizationId={context.organization.id} />
            )}
          </div>

          <Panel id="venues-title" title={home.venuesTitle}>
            <ul className="grid gap-3">
              {venues.map((venue) => (
                <li key={venue.id} className="rounded-2xl bg-muted/60 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{venue.name}</p>
                      {venue.status === "LIVE" ? (
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <Link
                            href={`/go/${venue.slug}/table`}
                            target="_blank"
                            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline"
                          >
                            {home.guestLink}
                            <ExternalLink aria-hidden="true" className="size-3.5" />
                          </Link>
                          <Link
                            href={
                              paths.venue(context.organization.slug, venue.slug, "experience") +
                              "#venue-links"
                            }
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-leaf underline-offset-4 hover:underline"
                          >
                            <QrCode aria-hidden="true" className="size-4" />
                            <bdi dir="ltr">QR / NFC</bdi>
                          </Link>
                        </div>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        <bdi dir="ltr">papupay.com/go/{venue.slug}/table</bdi>
                      </p>
                    </div>
                    <VenueLiveSwitch
                      venueId={venue.id}
                      venueName={venue.name}
                      live={venue.status === "LIVE"}
                    />
                  </div>
                  {venue.subscription && (
                    <Link
                      href={paths.venue(context.organization.slug, venue.slug, "billing")}
                      className={cn(
                        "mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-sm hover:underline",
                        ["due", "grace", "attention", "overdue"].includes(
                          venue.subscription.state,
                        ) && "text-destructive",
                      )}
                    >
                      <span className="font-semibold">{t.nav.billing} ›</span>
                      <span>
                        {billing.state[venue.subscription.state]}{" "}
                        {venue.subscription.date?.toLocaleDateString(intlLocale[locale], {
                          dateStyle: "medium",
                          timeZone: "Europe/Warsaw",
                        })}
                      </span>
                    </Link>
                  )}
                  <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
                    {(["returns", "redemptions", "clicks"] as const).map((metric) => (
                      <div key={metric} className="flex flex-col-reverse justify-end gap-1">
                        <dt className="text-xs font-medium text-muted-foreground">
                          {home[metric]}
                        </dt>
                        <dd className="font-heading text-2xl font-bold tabular-nums">
                          {venue.activity[metric].toLocaleString(locale)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">{home.activityHint}</p>
                  {canEditSettings(context.role) ? (
                    <div className="mt-4 border-t border-border/70 pt-4">
                      <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t.venue.checklistTitle}
                      </p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {(Object.keys(checklistLinks) as (keyof typeof checklistLinks)[]).map(
                          (item) => {
                            const done = venue.checklist[item];
                            const Icon = done ? CircleCheck : CircleDashed;
                            return (
                              <li key={item}>
                                <Link
                                  href={paths.venue(
                                    context.organization.slug,
                                    venue.slug,
                                    checklistLinks[item],
                                  )}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold outline-none focus-visible:outline-3 focus-visible:outline-leaf",
                                    done
                                      ? "bg-secondary text-leaf"
                                      : "bg-white/80 text-leaf/70 hover:text-leaf",
                                  )}
                                >
                                  <Icon aria-hidden="true" className="size-4" />
                                  {t.venue.checklist[item]}
                                  <span className="sr-only">
                                    {done ? " ✓" : ` (${t.venue.edit})`}
                                  </span>
                                </Link>
                              </li>
                            );
                          },
                        )}
                      </ul>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </ContentArea>
  );
};
