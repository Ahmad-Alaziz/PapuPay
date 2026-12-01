import { Suspense } from "react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { CounterScreen } from "@/components/dashboard/counter-screen";
import { PageHeading } from "@/components/dashboard/form";
import { canEditSettings } from "@/merchant/auth/organization";
import { getDashboardDictionary } from "@/merchant/i18n";
import { requireCounterVenue } from "@/merchant/venues";

const CounterPage = (props: PageProps<"/dashboard/[org]/[venue]/counter">) => {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Counter {...props} />
    </Suspense>
  );
};

export default CounterPage;

// Everyone in the merchant can stamp here, staff included; owners and managers can also undo.
const Counter = async ({ params }: PageProps<"/dashboard/[org]/[venue]/counter">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireCounterVenue(org, venueSlug);
  const { t } = await getDashboardDictionary();
  return (
    <ContentArea>
      <PageHeading eyebrow={venue.name} title={t.counter.title} body={t.counter.body} />
      <CounterScreen venueId={venue.id} canUndo={canEditSettings(context.role)} />
    </ContentArea>
  );
};
