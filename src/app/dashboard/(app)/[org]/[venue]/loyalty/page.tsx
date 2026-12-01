import { Suspense } from "react";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { LoyaltyWizard, type WizardVersion } from "@/components/dashboard/loyalty-wizard";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { getDashboardDictionary } from "@/merchant/i18n";
import { getLoyalty } from "@/merchant/loyalty";
import {
  defaultRules,
  programLanguages,
  wizardSteps,
  type LoyaltyRules,
  type WizardStep,
} from "@/merchant/loyalty-rules";
import { getVenueDraft, requireVenue } from "@/merchant/venues";

const LoyaltyPage = (props: PageProps<"/dashboard/[org]/[venue]/loyalty">) => {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <Loyalty {...props} />
    </Suspense>
  );
};

export default LoyaltyPage;

const Loyalty = async ({ params, searchParams }: PageProps<"/dashboard/[org]/[venue]/loyalty">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft, loyalty] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
    getLoyalty(venue.id),
  ]);

  // The wizard opens where the merchant left off; ?step= jumps to a step already reached.
  const completed = wizardSteps.filter((step) => loyalty?.completed.has(step));
  const requested = typeof query.step === "string" ? (query.step as WizardStep) : undefined;
  const firstOpen = wizardSteps.find((step) => !completed.includes(step)) ?? "review";
  const reachable = (step: WizardStep) =>
    step === "reward" || completed.includes(wizardSteps[wizardSteps.indexOf(step) - 1]);
  const initialStep =
    requested && wizardSteps.includes(requested) && reachable(requested) ? requested : firstOpen;

  const rules = loyalty?.rules;
  const text = (language: (typeof programLanguages)[number]) => ({
    name: loyalty?.copy[language]?.name ?? "",
    description: loyalty?.copy[language]?.description ?? "",
    reward: loyalty?.copy[language]?.reward ?? "",
  });
  const latest = loyalty?.versions[0];
  const latestRules: LoyaltyRules | null = latest
    ? {
        reward: latest.reward as LoyaltyRules["reward"],
        stampsRequired: latest.stampsRequired,
        earnMethod: latest.earnMethod,
        amountPerStampMinor: latest.amountPerStampMinor,
        currency: latest.currency,
        maxPerTransaction: latest.maxPerTransaction,
        maxPerDay: latest.maxPerDay,
        expiryMonths: latest.expiryMonths,
        requireReceipt: latest.requireReceipt,
      }
    : null;
  const versions: WizardVersion[] = (loyalty?.versions ?? []).map((version) => ({
    id: version.id,
    version: version.version,
    stampsRequired: version.stampsRequired,
    reward: version.reward as Record<string, string>,
    earnMethod: version.earnMethod,
    amountPerStampMinor: version.amountPerStampMinor,
    currency: version.currency,
    createdAt: version.createdAt.toISOString(),
  }));

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="loyalty"
      title={t.loyalty.title}
      body={t.loyalty.body}
      draft={draft}
    >
      <LoyaltyWizard
        venueId={venue.id}
        venueName={venue.name}
        theme={draft.themePreset}
        initialStep={initialStep}
        initialCompleted={completed}
        versions={versions}
        latestRules={latestRules}
        initial={{
          reward: {
            stampsRequired: String(rules?.stampsRequired ?? defaultRules.stampsRequired),
            pl: text("pl"),
            en: text("en"),
            ru: text("ru"),
            uk: text("uk"),
          },
          earning: {
            earnMethod: rules?.earnMethod ?? "PER_PURCHASE",
            amountPerStamp: rules?.amountPerStampMinor
              ? String(rules.amountPerStampMinor / 100).replace(".", ",")
              : "",
            requireReceipt: rules?.requireReceipt ?? false,
          },
          limits: {
            maxPerTransaction: rules?.maxPerTransaction ? String(rules.maxPerTransaction) : "",
            maxPerDay: rules?.maxPerDay ? String(rules.maxPerDay) : "",
          },
          expiry: {
            expiry: rules?.expiryMonths ? "months" : "never",
            expiryMonths: String(rules?.expiryMonths ?? 12),
          },
        }}
      />
    </VenueSettingsPage>
  );
};
