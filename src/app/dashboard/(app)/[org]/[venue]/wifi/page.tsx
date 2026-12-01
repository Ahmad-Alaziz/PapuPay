import { Suspense } from "react";
import QRCode from "qrcode";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Panel, pickMessage } from "@/components/dashboard/form";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { WifiForm } from "@/components/dashboard/venue-forms";
import { getDashboardDictionary } from "@/merchant/i18n";
import { wifiQrPayload } from "@/merchant/venue-rules";
import { getVenueDraft, getWifiPassword, requireVenue } from "@/merchant/venues";

const WifiPage = (props: PageProps<"/dashboard/[org]/[venue]/wifi">) => {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <WifiSettings {...props} />
    </Suspense>
  );
};

export default WifiPage;

const WifiSettings = async ({
  params,
  searchParams,
}: PageProps<"/dashboard/[org]/[venue]/wifi">) => {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
  ]);
  const copy = t.venue.wifi;
  const wifi = draft.wifi;

  // The test code needs the real password, so it's only built for people who can edit the venue.
  const testCode = wifi
    ? await QRCode.toString(
        wifiQrPayload(
          wifi.ssid,
          wifi.security,
          wifi.security === "NOPASS" ? "" : await getWifiPassword(venue.id),
          wifi.hidden,
        ),
        {
          type: "svg",
          margin: 1,
          errorCorrectionLevel: "M",
          color: { dark: "#173d2b", light: "#ffffff" },
        },
      )
    : null;

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="wifi"
      title={copy.title}
      body={copy.body}
      notice={pickMessage(t.venue.notices, query.notice)}
      error={pickMessage(copy.errors, query.error)}
      draft={draft}
    >
      <WifiForm
        venueId={venue.id}
        hasWifi={Boolean(wifi)}
        savedSecurity={wifi?.hasPassword ? wifi.security : null}
        defaults={{ ssid: wifi?.ssid ?? "", security: wifi?.security ?? "WPA", password: "" }}
      />

      {testCode ? (
        <Panel id="wifi-test-title" title={copy.testTitle} description={copy.testBody}>
          <details className="group">
            <summary className="inline-flex cursor-pointer list-none items-center rounded-full border border-leaf/25 px-4 py-2 text-sm font-semibold outline-none hover:border-leaf focus-visible:outline-3 focus-visible:outline-leaf group-open:mb-5">
              {copy.testShow}
            </summary>
            <div
              role="img"
              aria-label={copy.testTitle}
              className="w-56 rounded-2xl border border-border bg-white p-3 [&_svg]:size-full"
              // Generated on the server by the qrcode library from the saved network.
              dangerouslySetInnerHTML={{ __html: testCode }}
            />
          </details>
        </Panel>
      ) : null}
    </VenueSettingsPage>
  );
};
