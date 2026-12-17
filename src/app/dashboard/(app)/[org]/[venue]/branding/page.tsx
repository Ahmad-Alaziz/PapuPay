import { Suspense } from "react";
import { AssetUpload } from "@/components/dashboard/asset-upload";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Panel, pickMessage } from "@/components/dashboard/form";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { BrandingForm } from "@/components/dashboard/venue-forms";
import type { BrandingValues } from "@/merchant/forms";
import { getDashboardDictionary } from "@/merchant/i18n";
import { uploadRules } from "@/merchant/venue-rules";
import { getVenueDraft, requireVenue } from "@/merchant/venues";

const BrandingPage = (props: PageProps<"/dashboard/[org]/[venue]/branding">) => {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <Branding {...props} />
    </Suspense>
  );
};

export default BrandingPage;

const Branding = async ({
  params,
  searchParams,
}: PageProps<"/dashboard/[org]/[venue]/branding">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
  ]);
  const copy = t.venue.branding;
  const imageTypes = uploadRules.BANNER.types.join(",");

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="branding"
      title={copy.title}
      body={copy.body}
      notice={pickMessage(t.venue.notices, query.notice)}
      error={pickMessage(copy.errors, query.error)}
      draft={draft}
    >
      <Panel id="banner-title" title={copy.bannerTitle} description={copy.bannerBody}>
        <AssetUpload
          venueId={venue.id}
          kind="BANNER"
          current={draft.banner}
          accept={imageTypes}
          hint={t.venue.upload.bannerHint}
          labels={t.venue.upload}
          title={copy.bannerTitle}
        />
      </Panel>

      <Panel id="logo-title" title={copy.logoTitle} description={copy.logoBody}>
        <AssetUpload
          venueId={venue.id}
          kind="LOGO"
          current={draft.logo}
          accept={imageTypes}
          hint={t.venue.upload.imageHint}
          labels={t.venue.upload}
          title={copy.logoTitle}
        />
      </Panel>

      <Panel
        id="logo-dark-title"
        title={
          {
            en: "Logo on dark backgrounds",
            pl: "Logo na ciemnym tle",
            uk: "Логотип на темному тлі",
            ru: "Логотип на тёмном фоне",
            ar: "الشعار على الخلفيات الداكنة",
          }[locale]
        }
      >
        <AssetUpload
          venueId={venue.id}
          kind="LOGO_WHITE"
          current={draft.logoWhite}
          surface="dark"
          accept={imageTypes}
          hint={t.venue.upload.imageHint}
          labels={t.venue.upload}
          title={copy.logoTitle}
        />
      </Panel>
      <BrandingForm
        venueId={venue.id}
        defaults={{
          venueName: venue.name,
          address: draft.address,
          mapUrl: draft.mapUrl,
          themePreset: draft.themePreset,
          colors: draft.colors,
          font: (draft.font ?? "theme") as BrandingValues["font"],
        }}
      />
    </VenueSettingsPage>
  );
};
