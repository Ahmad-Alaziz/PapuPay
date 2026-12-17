"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { papupayMarkSrc } from "@/components/brand/papupay-logo";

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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" width={100} height={100} src={papupayMarkSrc} fetchPriority="high" />
        </div>
      )}
      {children}
      <VenueRouter />
    </div>
  );
};
