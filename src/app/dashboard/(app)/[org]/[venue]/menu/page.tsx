import { Suspense } from "react";
import { MenuEditor } from "@/components/dashboard/experience-forms";
import { AssetUpload } from "@/components/dashboard/asset-upload";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Panel, pickMessage } from "@/components/dashboard/form";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { getDashboardDictionary } from "@/merchant/i18n";
import { menuLanguages } from "@/merchant/venue-rules";
import { getVenueDraft, requireVenue } from "@/merchant/venues";

const MenuPage = (props: PageProps<"/dashboard/[org]/[venue]/menu">) => {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <Menu {...props} />
    </Suspense>
  );
};

export default MenuPage;

const Menu = async ({ params, searchParams }: PageProps<"/dashboard/[org]/[venue]/menu">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
  ]);
  const copy = t.venue.menu;

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="menu"
      title={copy.title}
      body={copy.body}
      notice={pickMessage(t.venue.notices, query.notice)}
      draft={draft}
    >
      <MenuEditor
        key={venue.id}
        venueId={venue.id}
        locale={locale}
        initial={draft.menuItems}
        upload={t.venue.upload}
      />
      {menuLanguages.map((language) => (
        <Panel
          key={language}
          id={`menu-${language}-title`}
          title={copy.languages[language]}
          description={language === "pl" ? copy.requiredNote : undefined}
        >
          <AssetUpload
            venueId={venue.id}
            kind="MENU_PDF"
            language={language}
            current={draft.menuPdf[language]}
            accept="application/pdf"
            hint={t.venue.upload.pdfHint}
            labels={t.venue.upload}
            title={`${copy.title} (${copy.languages[language]})`}
          />
        </Panel>
      ))}
    </VenueSettingsPage>
  );
};
