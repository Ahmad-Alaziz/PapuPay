import { PapupayLogo } from "@/components/brand/papupay-logo";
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
        <div className="venue-bootstrap-lockup">
          <PapupayLogo size={44} />
        </div>
      )}
      <div className="venue-bootstrap-content">
        {!home && <PapupayLogo size={28} className="venue-bootstrap-papu" />}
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
