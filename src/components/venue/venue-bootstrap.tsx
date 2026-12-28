import { CardSkeleton } from "@/guest/GuestSkeleton";
import type { VenueScreen } from "./venue-screens";
export { venueScreens, type VenueScreen } from "./venue-screens";

const HomeSkeleton = () => (
  <>
    <div className="venue-skeleton-cover">
      <div className="venue-skeleton-header" />
      <span>✦</span>
    </div>
    <div className="venue-skeleton-actions">
      <div className="venue-skeleton-menu" />
      <div className="venue-skeleton-ticket" />
      <div className="venue-skeleton-services">
        <div />
        <div />
      </div>
    </div>
  </>
);

const DestinationSkeleton = ({ screen }: { screen: VenueScreen }) => (
  <>
    <div className="venue-skeleton-nav">
      <span />
    </div>
    {screen === "menu" ? (
      <div className="venue-skeleton-catalog">
        <div className="guest-skeleton-title" />
        <div className="venue-skeleton-grid">
          {[0, 1, 2, 3].map((n) => (
            <div key={n}>
              <div className="guest-skeleton-lines" />
            </div>
          ))}
        </div>
      </div>
    ) : screen === "card" || screen === "restore" || screen === "wallet" ? (
      <div className="venue-skeleton-loyalty">
        <CardSkeleton />
      </div>
    ) : (
      <div className="venue-skeleton-service">
        <div className="guest-skeleton-title" />
        <div className="guest-skeleton-lines" />
      </div>
    )}
  </>
);

/** The static QR shell knows the destination but never guesses a venue's data. */
export const VenueBootstrap = ({ screen }: { screen: VenueScreen }) => (
  <main className="venue-bootstrap" data-screen={screen}>
    <h1 className="venue-skeleton-label">PapuPay</h1>
    <noscript>
      <p>
        Włącz JavaScript, aby korzystać z karty lojalnościowej, menu i pozostałych funkcji PapuPay.
      </p>
      <p lang="en">Enable JavaScript to open this venue.</p>
      <p lang="ar" dir="rtl">
        فعّل JavaScript لاستخدام بطاقة الولاء والقائمة وبقية مزايا PapuPay.
      </p>
    </noscript>
    <div aria-busy="true" aria-hidden="true" className="venue-skeleton">
      {screen === "home" ? <HomeSkeleton /> : <DestinationSkeleton screen={screen} />}
    </div>
  </main>
);
