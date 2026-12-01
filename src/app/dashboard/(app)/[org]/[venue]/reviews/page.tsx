import { Suspense } from "react";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Panel, pickMessage } from "@/components/dashboard/form";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { ReviewsForm } from "@/components/dashboard/venue-forms";
import { getDashboardDictionary } from "@/merchant/i18n";
import { getVenueDraft, requireVenue } from "@/merchant/venues";

const ReviewsPage = (props: PageProps<"/dashboard/[org]/[venue]/reviews">) => {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <Reviews {...props} />
    </Suspense>
  );
};

export default ReviewsPage;

const Reviews = async ({ params, searchParams }: PageProps<"/dashboard/[org]/[venue]/reviews">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
  ]);
  const copy = t.venue.reviews;

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="reviews"
      title={copy.title}
      body={copy.body}
      notice={pickMessage(t.venue.notices, query.notice)}
      error={pickMessage(copy.errors, query.error)}
      draft={draft}
    >
      <ReviewsForm
        venueId={venue.id}
        defaults={{ reviewUrl: draft.reviewUrl }}
        testLabel={copy.test}
      />

      <Panel id="review-how-title" title={copy.howTitle}>
        <ol className="grid list-decimal gap-2 pl-5 leading-relaxed text-muted-foreground marker:font-semibold marker:text-leaf">
          {copy.howSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Panel>
    </VenueSettingsPage>
  );
};
