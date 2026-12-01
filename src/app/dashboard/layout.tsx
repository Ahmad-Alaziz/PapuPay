import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Manrope } from "next/font/google";
import { brandFont } from "@/lib/brand-font";
import { venueFontVariables } from "@/lib/venue-fonts";
import "../globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "PapuPay · Panel", template: "%s · PapuPay" },
  applicationName: "PapuPay",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#fff5e7",
  colorScheme: "light",
};

// Separate root layout: the merchant dashboard shares the landing page's design
// tokens but none of its header, footer or locale-prefixed routes. Everything
// that depends on the request (language, and later the signed-in user) renders
// inside <DashboardShell>'s Suspense boundary.
interface DashboardRootLayoutProps {
  children: ReactNode;
}

const DashboardRootLayout = ({ children }: DashboardRootLayoutProps) => {
  return (
    <html lang="pl" className={`${brandFont.variable} ${manrope.variable} ${venueFontVariables}`}>
      <body className="min-h-dvh overflow-x-clip">{children}</body>
    </html>
  );
};

export default DashboardRootLayout;
