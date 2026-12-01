import { launchBrand } from "./launch-brand-data";
import type { VenueScreen } from "./venue-screens";
export { venueScreens, type VenueScreen } from "./venue-screens";

export interface VenueBootstrapProps {
  screen: VenueScreen;
  venue?: string;
}

/**
 * What the browser shows before the guest app loads. It's the same for every
 * venue: the app fetches the venue's name, artwork and theme from the guest
 * API, which reads them from the merchant dashboard.
 */
export const VenueBootstrap = ({ screen }: VenueBootstrapProps) => {
  const home = screen === "home";
  return (
    <main className="venue-bootstrap" data-home={home ? "true" : undefined}>
      {home && (
        <div className="venue-bootstrap-lockup" role="img" aria-label="PapuPay">
          <img src={launchBrand.mark} width={38} height={40} alt="" />
          <img src={launchBrand.wordmark} width={132} height={27} alt="" />
        </div>
      )}
      <div className="venue-bootstrap-content">
        {!home && (
          <img
            className="venue-bootstrap-papu"
            src="/assets/papupay-wordmark.svg"
            alt=""
            width={110}
            height={28}
          />
        )}
        <h1>PapuPay</h1>
        <noscript>
          <p>
            Włącz JavaScript, aby korzystać z karty lojalnościowej, menu i pozostałych funkcji
            PapuPay.
          </p>
        </noscript>
      </div>
    </main>
  );
};
