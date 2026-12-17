import { Suspense } from "react";
import Link from "next/link";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Panel } from "@/components/dashboard/form";
import { VenueCodes } from "@/components/dashboard/venue-codes";
import { GuestOptionsForm } from "@/components/dashboard/experience-forms";
import { experienceCopy } from "@/components/dashboard/experience-copy";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { getDashboardDictionary } from "@/merchant/i18n";
import { db } from "@/merchant/db";
import { requireVenue, getVenueDraft } from "@/merchant/venues";

type Props = PageProps<"/dashboard/[org]/[venue]/experience">;
const Experience = async ({ params, searchParams }: Props) => {
  const { org, venue: slug } = await params;
  const { venue } = await requireVenue(org, slug);
  const page = Math.max(1, Math.min(100000, Math.trunc(Number((await searchParams).page) || 1)));
  const [{ timezone, loyalty }, { locale, t }, draft, notes] = await Promise.all([
    db.venue.findUniqueOrThrow({
      where: { id: venue.id },
      select: {
        timezone: true,
        loyalty: { select: { versions: { select: { version: true }, take: 1 } } },
      },
    }),
    getDashboardDictionary(),
    getVenueDraft(venue.id),
    db.venueFeedback.findMany({
      where: { venueId: venue.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * 20,
      take: 21,
    }),
  ]);
  const text = experienceCopy(locale);
  const { features, bannerMode, wifiUrl } = draft;
  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      venue={venue}
      title={t.nav.experience}
      body={venue.name}
      draft={draft}
    >
      <GuestOptionsForm
        key={venue.id}
        venueId={venue.id}
        locale={locale}
        initial={{ features, bannerMode, wifiUrl, instagram: draft.instagram }}
        labels={t.nav}
      />
      {venue.status === "LIVE" && (
        <VenueCodes
          slug={venue.slug}
          locale={locale}
          menu={
            features.menu &&
            (draft.menuItems.length > 0 || Object.values(draft.menuPdf).some(Boolean))
          }
          card={features.loyalty && Boolean(loyalty?.versions.length)}
        />
      )}
      <Panel id="inbox" title={text.inbox}>
        {!notes.length && <p className="text-muted-foreground">{text.empty}</p>}
        <ul className="grid gap-3">
          {notes.slice(0, 20).map((note) => (
            <li key={note.id} className="rounded-2xl bg-secondary/60 p-5">
              <time
                className="text-xs font-semibold text-muted-foreground"
                dateTime={note.createdAt.toISOString()}
              >
                {note.createdAt.toLocaleString(locale, {
                  timeZone: timezone,
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
              <p className="mt-2 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                {note.message}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between font-semibold underline">
          {page > 1 && <Link href={"?page=" + (page - 1) + "#inbox"}>{text.newer}</Link>}
          {notes.length > 20 && <Link href={"?page=" + (page + 1) + "#inbox"}>{text.older}</Link>}
        </div>
      </Panel>
    </VenueSettingsPage>
  );
};
const ExperiencePage = (props: Props) => (
  <Suspense fallback={<ContentSkeleton wide />}>
    <Experience {...props} />
  </Suspense>
);
export default ExperiencePage;
