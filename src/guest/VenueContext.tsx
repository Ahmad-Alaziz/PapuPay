import { createContext, useContext, type ReactNode } from "react";
import type { VenueStatus } from "./api";
import { guestPath, type View } from "./route";

type GuestView = Exclude<View, "missing">;
export const VenueContext = createContext<{
  venue: VenueStatus;
  apiBase: string;
  navigate?: (view: GuestView) => void;
} | null>(null);
/** The venue being shown. GuestApp provides it once the venue has loaded. */
export const useVenue = () => {
  const value = useContext(VenueContext);
  if (!value) throw new Error("useVenue() needs the GuestApp venue provider.");
  return value;
};
export interface GuestLinkProps {
  view: GuestView;
  children: ReactNode;
  className?: string;
}

export const GuestLink = ({ view, children, className }: GuestLinkProps) => {
  const { venue, navigate } = useVenue();
  return (
    <a
      className={className}
      href={guestPath(view, venue.id)}
      onClick={(event) => {
        if (
          !navigate ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        navigate(view);
      }}
    >
      {children}
    </a>
  );
};
