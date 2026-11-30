import { NextResponse, type NextRequest } from "next/server";
import { localeCookie, locales } from "@/i18n/config";
import { negotiateLocale } from "@/i18n/negotiate";
import { venueScreens } from "@/components/venue/venue-screens";

// /v/<slug> and /v/<slug>/<screen>. Anything else under /v is rejected here:
// the venue page streams its prerendered shell before it can call notFound(),
// so a first visit to a bad URL would otherwise answer 200.
const venuePath = new RegExp(
  `^/v/[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?(?:/(?:${venueScreens.filter((screen) => screen !== "home").join("|")}))?/?$`,
);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/v" || pathname.startsWith("/v/")) {
    if (venuePath.test(pathname)) return;
    // No such route: Next.js renders its not-found page with a 404.
    return NextResponse.rewrite(new URL("/_venue-not-found", request.url));
  }
  const hasPrefix = locales.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );
  if (hasPrefix) return;

  const locale = negotiateLocale(
    request.cookies.get(localeCookie)?.value,
    request.headers.get("accept-language"),
  );
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Keep the full app, venue invocation URLs and the merchant dashboard outside
  // the marketing locales.
  matcher: [
    "/((?!(?:api|app|clip|go|v|dashboard)(?:/|$)|_next/|.*\\..*).*)",
    "/v/:path*",
  ],
};
