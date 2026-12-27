// Dashboard addresses. The organisation (and venue) are always in the path, so
// a page never depends on hidden state and several can be open side by side.

export const venueSections = [
  "counter",
  "billing",
  "experience",
  "branding",
  "wifi",
  "reviews",
  "menu",
  "loyalty",
] as const;
export type VenueSection = (typeof venueSections)[number];

export const paths = {
  home: () => "/dashboard",
  organization: (organization: string) => `/dashboard/${organization}`,
  team: (organization: string) => `/dashboard/${organization}/team`,
  venue: (organization: string, venue: string, section: VenueSection = "branding") =>
    `/dashboard/${organization}/${venue}/${section}`,
};

/** Appends ?notice= / ?error= / ?step= style parameters. */
export const withQuery = (path: string, query: Record<string, string | undefined>) => {
  const entries = Object.entries(query).filter((entry): entry is [string, string] =>
    Boolean(entry[1]),
  );
  return entries.length ? `${path}?${new URLSearchParams(entries)}` : path;
};
