import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Keep visited pages in the browser for a minute, so going back to a
    // dashboard section is instant instead of rendering it again. Dashboard
    // actions drop these copies whenever they change data (src/merchant/refresh.ts).
    staleTimes: { dynamic: 60 },
  },
  outputFileTracingIncludes: {
    "/api/\\[...venue\\]": ["./src/guest-api/wallet-assets/*.png"],
    // The Counter's QR reader for Safari (src/app/dashboard/scanner).
    "/dashboard/scanner/zxing_reader.wasm": [
      "./node_modules/zxing-wasm/dist/reader/zxing_reader.wasm",
    ],
  },
  outputFileTracingExcludes: {
    "/api/\\[...venue\\]": ["./build/**/*", "./.env*", "./**/*.{p8,p12}"],
  },
  env: {
    NEXT_PUBLIC_APPLE_WALLET_BADGES: ["en", "pl", "ru", "uk"]
      .filter((language) =>
        existsSync(join(process.cwd(), "public/assets/wallet", `apple-${language}.svg`)),
      )
      .join(","),
  },
  async redirects() {
    return [
      ...["/app.html", "/en/app", "/pl/app", "/clip", "/clip.html"].map((source) => ({
        source,
        destination: "/app",
        permanent: true,
      })),
      // The merchant list moved to the dashboard's home.
      { source: "/dashboard/admin", destination: "/dashboard", permanent: false },
    ];
  },
  async rewrites() {
    return [
      { source: "/go/:venue/table", destination: "/v/:venue" },
      { source: "/go/:venue/menu", destination: "/v/:venue/menu" },
      { source: "/go/:venue/counter", destination: "/v/:venue/card" },
    ];
  },
  async headers() {
    return [
      {
        // Apple fetches this to verify the App Clip and universal links. It has no extension, so set the type.
        source: "/.well-known/apple-app-site-association",
        headers: [
          { key: "Content-Type", value: "application/json" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
