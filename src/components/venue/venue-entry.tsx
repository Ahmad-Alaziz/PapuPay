"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { PapupayLogo } from "@/components/brand/papupay-logo";

// The verified client experience uses native dialogs, browser history, and
// storage. Retain an accessible, useful server-rendered shell while it loads.
const VenueRouter = dynamic(() => import("./venue-router").then(({ VenueRouter }) => VenueRouter), {
  ssr: false,
});

export interface VenueEntryProps {
  children: ReactNode;
  arrival?: boolean;
}

export const VenueEntry = ({ children, arrival = false }: VenueEntryProps) => {
  return (
    <div className="venue-entry">
      {arrival && (
        <div className="papu-launch-film" aria-hidden="true">
          <PapupayLogo size={60} className="papu-launch-brand" />
        </div>
      )}
      {children}
      <VenueRouter />
    </div>
  );
};
