export type View =
  | "home"
  | "menu"
  | "card"
  | "reviews"
  | "wifi"
  | "wallet"
  | "restore"
  | "missing";
export type GuestRoute = { view: View; placement?: "table" | "counter" };
export function venueId(pathname: string) {
  const match = pathname.match(
    /^\/(?:v|go)\/([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)(?:\/|$)/,
  );
  return match?.[1] ?? null;
}
export function guestPath(view: Exclude<View, "missing">, id: string) {
  const base = `/v/${id}`;
  return view === "home" ? base : `${base}/${view}`;
}
export function guestRoute(pathname: string): GuestRoute {
  const path = pathname.replace(/\/$/, "") || "/";
  const venue = path.match(
    /^\/v\/([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)(?:\/(menu|card|reviews|wifi|wallet|restore))?$/,
  );
  if (venue) return { view: (venue[2] || "home") as View };
  const placement = path.match(
    /^\/go\/[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?\/(table|counter|menu)$/,
  );
  if (placement)
    return placement[1] === "menu"
      ? { view: "menu" }
      : {
          view: placement[1] === "counter" ? "card" : "home",
          placement: placement[1] as "table" | "counter",
        };
  return { view: "missing" };
}
