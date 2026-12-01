import { openCardStore } from "@/merchant/cards/store";
import { createPapupayApi } from "@/guest-api/api";
import { liveGuestVenue } from "@/merchant/guest-catalog";

let api: ReturnType<typeof createPapupayApi> | undefined;

const handle = (request: Request) => {
  // Access request data before preparing the backend so prerendering never
  // resolves deployment configuration or initializes a database pool.
  void request.url;
  try {
    // Venues switched to live in the merchant dashboard are read from its
    // tables on each request, so merchants' saves reach guests straight away.
    // Their loyalty cards and Wallet passes are in the dashboard's tables too.
    api ??= createPapupayApi({
      catalog: liveGuestVenue,
      openStore: (venue) => openCardStore(venue.venueId),
    });
  } catch (error) {
    console.error(
      "PapuPay venue API configuration unavailable",
      error instanceof Error ? error.name : "Error",
    );
    return Response.json(
      { error: "venue_service_unavailable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      },
    );
  }
  return api.handle(request);
};

export { handle as GET, handle as HEAD, handle as POST, handle as DELETE };
