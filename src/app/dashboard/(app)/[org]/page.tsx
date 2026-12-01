import { Suspense } from "react";
import Link from "next/link";
import { CircleCheck, CircleDashed, ExternalLink, ScanLine } from "lucide-react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { PageHeading, Panel } from "@/components/dashboard/form";
import { VenueLiveSwitch } from "@/components/dashboard/venue-live-switch";
import { canEditSettings, requireOrganization } from "@/merchant/auth/organization";
import { db } from "@/merchant/db";
import { getDashboardDictionary } from "@/merchant/i18n";
import { getLoyalty } from "@/merchant/loyalty";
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
  const { t } = await getDashboardDictionary();
  const { home } = t;
  const venues = canEditSettings(context.role)
    ? await Promise.all(
        (
          await db.venue.findMany({
            where: { organizationId: context.organization.id },
            select: { id: true, name: true, slug: true, status: true },
            orderBy: { createdAt: "asc" },
          })
        ).map(async (venue) => {
          const [draft, loyalty] = await Promise.all([
            getVenueDraft(venue.id),
            getLoyalty(venue.id),
          ]);
          return {
            ...venue,
            checklist: {
              ...draftChecklist(draft),
              loyalty: Boolean(loyalty?.completed.has("expiry")),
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
          <PageHeading eyebrow={context.organization.name} title={home.title} body={home.body} />

          <Panel id="venues-title" title={home.venuesTitle}>
            <ul className="grid gap-3">
              {venues.map((venue) => (
                <li key={venue.id} className="rounded-2xl bg-muted/60 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{venue.name}</p>
                      <Link
                        href={`/v/${venue.slug}`}
                        target="_blank"
                        className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline"
                      >
                        {home.guestLink}: papupay.com/v/{venue.slug}
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                      </Link>
                    </div>
                    <VenueLiveSwitch
                      venueId={venue.id}
                      venueName={venue.name}
                      live={venue.status === "LIVE"}
                    />
                  </div>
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
