import { PapupayLogo } from "@/components/brand/papupay-logo";
import type { VenueScreen } from "./venue-screens";
export { venueScreens, type VenueScreen } from "./venue-screens";

export interface VenueBootstrapProps {
  screen: VenueScreen;
  venue?: string;
}

// Sweeto's pre-load screen keeps its own photo, logo and links; every other
// venue gets a plain PapuPay screen until the guest app has loaded its details.
const sweetoHeadings: Record<VenueScreen, string> = {
  home: "Sweeto",
  menu: "Menu Sweeto",
  card: "Karta lojalnościowa Sweeto",
  reviews: "Opinie o Sweeto",
  wifi: "Wi-Fi w Sweeto",
  feedback: "Sugestie",
  wallet: "Portfel · Sweeto",
  restore: "Odzyskaj kartę Sweeto",
};

/** What the browser shows before the guest app loads. */
export const VenueBootstrap = ({ screen, venue }: VenueBootstrapProps) => {
  const sweeto = venue === "sweeto";
  const home = screen === "home";
  return (
    <main
      className="venue-bootstrap"
      data-sweeto={sweeto && !home ? "true" : undefined}
      data-home={home ? "true" : undefined}
    >
      {home && (
        <div className="venue-bootstrap-lockup">
          <PapupayLogo size={44} />
        </div>
      )}
      <div className="venue-bootstrap-content">
        {!home &&
          (sweeto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="venue-bootstrap-brand"
              src="/assets/sweeto/logo-white.png"
              alt=""
              width={398}
              height={63}
            />
          ) : (
            <PapupayLogo size={28} className="venue-bootstrap-papu" />
          ))}
        <h1>{sweeto ? sweetoHeadings[screen] : "PapuPay"}</h1>
        <noscript>
          <p>
            Włącz JavaScript, aby korzystać z karty lojalnościowej, menu i pozostałych funkcji
            PapuPay.
          </p>
          <p lang="ar" dir="rtl">
            فعّل JavaScript لاستخدام بطاقة الولاء والقائمة وبقية مزايا PapuPay.
          </p>
        </noscript>
      </div>
    </main>
  );
};
