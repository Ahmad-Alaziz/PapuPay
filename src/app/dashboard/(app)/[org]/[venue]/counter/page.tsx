import { Suspense } from "react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { CounterScreen } from "@/components/dashboard/counter-screen";
import type { Metadata } from "next";
import { paths } from "@/merchant/paths";
import { canEditSettings } from "@/merchant/auth/organization";
import { getDashboardDictionary } from "@/merchant/i18n";
import { requireCounterVenue } from "@/merchant/venues";

export const generateMetadata = async ({
  params,
}: PageProps<"/dashboard/[org]/[venue]/counter">): Promise<Metadata> => {
  const { org, venue } = await params;
  return {
    title: { absolute: "PapuPay Counter" },
    manifest: `/dashboard/scanner/manifest.webmanifest?start=${encodeURIComponent(paths.venue(org, venue, "counter"))}`,
  };
};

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
      <header
        data-scanner
        className="mx-auto mb-4 flex max-w-lg flex-wrap items-baseline justify-between gap-2"
      >
        <h1 className="font-heading text-2xl font-bold text-leaf">{t.counter.title}</h1>
        <span className="break-all text-sm font-semibold text-muted-foreground">{venue.name}</span>
        <p className="sr-only">{t.counter.body}</p>
      </header>
      <CounterScreen key={venue.id} venueId={venue.id} canUndo={canEditSettings(context.role)} />
    </ContentArea>
  );
};
