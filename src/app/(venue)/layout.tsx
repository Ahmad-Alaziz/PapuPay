import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { brandFont } from "@/lib/brand-font";
import { venueFontVariables } from "@/lib/venue-fonts";
import "./venue.css";

export const metadata: Metadata = {
  // The guest app sets the venue's own name as the title once it has loaded.
  title: "PapuPay",
  description: "Menu, karta lojalnościowa i Wi-Fi w PapuPay.",
  applicationName: "PapuPay",
  icons: {
    icon: [
      { url: "/assets/papupay-logo.svg", type: "image/svg+xml" },
      { url: "/assets/papupay-logo.ico", sizes: "any" },
    ],
    apple: "/assets/papupay-app-192.png",
  },
  manifest: "/guest.webmanifest",
  robots: { index: false, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#102e24",
  colorScheme: "light",
};

// A distinct root layout intentionally excludes the marketing site's header,
// footer, Tailwind reset, and font/global styles.
interface VenueLayoutProps {
  children: ReactNode;
}

const VenueLayout = ({ children }: VenueLayoutProps) => {
  return (
    <html
      lang="pl"
      className={`${brandFont.variable} ${venueFontVariables}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
};

export default VenueLayout;
