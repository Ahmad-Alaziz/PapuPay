// The guest screens under /v/<slug>; shared by the venue page and the proxy.
export const venueScreens = [
  "home",
  "menu",
  "card",
  "reviews",
  "feedback",
  "wifi",
  "wallet",
  "restore",
] as const;
export type VenueScreen = (typeof venueScreens)[number];
