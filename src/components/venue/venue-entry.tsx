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
        // PapuPay's arrival film (packages/motion/papupay-arrival), still for reduced motion.
        <div className="papu-launch-film" aria-hidden="true">
          <picture>
            <source
              media="(prefers-reduced-motion: no-preference)"
              srcSet="/assets/papupay-arrival.webp"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" width={340} height={110} src={papupayMarkSrc} fetchPriority="high" />
          </picture>
        </div>
      )}
      {children}
      <VenueRouter />
    </div>
  );
};
