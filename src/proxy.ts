import { NextResponse, type NextRequest } from "next/server";
import { counterPath } from "@/merchant/counter";
import { localeCookie, locales } from "@/i18n/config";
import { negotiateLocale } from "@/i18n/negotiate";
import { venueScreens } from "@/components/venue/venue-screens";

// /v/<slug> and /v/<slug>/<screen>. Anything else under /v is rejected here:
// the venue page streams its prerendered shell before it can call notFound(),
// so a first visit to a bad URL would otherwise answer 200.
const venuePath = new RegExp(
  `^/v/[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?(?:/(?:${venueScreens.filter((screen) => screen !== "home").join("|")}))?/?$`,
);

export const proxy = (request: NextRequest) => {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/dashboard/")) {
    const next = counterPath(pathname);
    if (!next) return;
    const headers = new Headers(request.headers);
    headers.set("x-papupay-counter", next);
    return NextResponse.next({ request: { headers } });
  }
  if (pathname === "/v" || pathname.startsWith("/v/")) {
    if (venuePath.test(pathname)) return;
    return new NextResponse(null, { status: 404 });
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
};

export const config = {
  // Keep the API, venue invocation URLs and the merchant dashboard outside the
  // marketing locales.
  matcher: [
    "/((?!(?:api|go|v|showcase|dashboard)(?:/|$)|_next/|.*\\..*).*)",
    "/v/:path*",
    "/dashboard/:org/:venue/counter",
  ],
};
