import { notFound } from "next/navigation";
import VenueEntry from "@/components/venue/venue-entry";
import VenueBootstrap, {
  venueScreens,
  type VenueScreen,
} from "@/components/venue/venue-bootstrap";

const slug = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

// Cache Components needs at least one param to prerender the route's shell.
// The page is the same for every venue (the browser loads the venue from the
// guest API), so a placeholder slug is enough; real slugs render on their
// first request and are cached.
export function generateStaticParams() {
  return venueScreens.map((screen) => ({
    path: screen === "home" ? ["example"] : ["example", screen],
  }));
}

export default async function VenuePage({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const [venue, destination = "home"] = path;
  if (
    path.length > 2 ||
    !venue ||
    !slug.test(venue) ||
    !venueScreens.includes(destination as VenueScreen)
  )
    notFound();
  if (path.length === 2 && destination === "home") notFound();
  return (
    <VenueEntry arrival={destination === "home"}>
      <VenueBootstrap screen={destination as VenueScreen} venue={venue} />
    </VenueEntry>
  );
}
