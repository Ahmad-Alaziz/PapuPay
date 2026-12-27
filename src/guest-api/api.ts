import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { ApiError } from "./api-error.ts";
import { createGoogleWalletSigner } from "./google-wallet.ts";
import type { GuestStore, LiveVenue } from "./types.ts";
import { guestBrand, venueIdPattern, type Brand } from "./venues.ts";
import { createWalletSigner } from "./wallet.ts";
import { createWalletProtocol } from "./wallet-protocol.ts";
import { createWalletRecovery } from "./wallet-recovery.ts";

type Env = Record<string, string | undefined>;
type Wallet = Pick<
  ReturnType<typeof createWalletSigner>,
  "passTypeId" | "updateOrigin" | "available" | "issue" | "close"
>;

// The guest API behind /api/v/<venue>/…, used by the App Clip and the web app.
// Venues, their settings and their loyalty cards all come from the merchant
// dashboard: `catalog` returns a live venue's settings (src/merchant/guest-catalog.ts)
// and `openStore` its card store (src/merchant/cards/store.ts).

const guestLifetime = 60 * 60 * 24 * 365;
const privateToken = () => randomBytes(32).toString("base64url");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export const configuredReviewLink = (value: unknown) => {
  try {
    const url = new URL(String(value));
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    const { hostname, pathname } = url;
    if (hostname === "g.page" && /^\/r\/[\w-]+\/review\/?$/.test(pathname)) return url.href;
    if (
      hostname === "search.google.com" &&
      pathname === "/local/writereview" &&
      url.searchParams.get("placeid")
    )
      return url.href;
    if (hostname === "maps.app.goo.gl" && /^\/[\w-]+\/?$/.test(pathname)) return url.href;
    if (hostname === "goo.gl" && /^\/maps\/[\w-]+\/?$/.test(pathname)) return url.href;
    if (
      ["www.google.com", "www.google.pl"].includes(hostname) &&
      pathname.startsWith("/maps/place/")
    )
      return url.href;
    return null;
  } catch {
    return null;
  }
};

const configuredMenuPdf = (value: unknown) => {
  if (typeof value === "string" && /^\/assets\/[a-z0-9-]+\/[a-z0-9-]+\.pdf$/.test(value))
    return value;
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

const configuredWifi = (ssid: unknown, password: unknown, security: unknown, hidden: unknown) => {
  const validText = (value: unknown, maxBytes: number): value is string =>
    typeof value === "string" &&
    value.length > 0 &&
    Buffer.byteLength(value, "utf8") <= maxBytes &&
    !/[\u0000-\u001f\u007f-\u009f]/.test(value);
  if (!validText(ssid, 32)) return null;
  if (
    (security != null && typeof security !== "string") ||
    (hidden != null && typeof hidden !== "string")
  )
    return null;

  const type = ((security as string | null | undefined) || "WPA").trim().toUpperCase();
  if (!["WPA", "WEP", "NOPASS"].includes(type)) return null;
  const isHidden = ((hidden as string | null | undefined) || "false").trim().toLowerCase();
  if (!["true", "false", "1", "0"].includes(isHidden)) return null;
  if (type !== "NOPASS" && !validText(password, 64)) return null;
  if (type === "WPA") {
    const bytes = Buffer.byteLength(password as string, "utf8");
    if (bytes < 8 || (bytes > 63 && !/^[\da-f]{64}$/i.test(password as string))) return null;
  }

  return {
    settings: {
      ssid,
      security: type === "NOPASS" ? "nopass" : type,
      hidden: isHidden === "1" || isHidden === "true",
    },
    password: type === "NOPASS" ? "" : (password as string),
  };
};

const readCookie = (request: Request, name: string) => {
  const pair = request.headers
    .get("cookie")
    ?.split(";")
    .find((part) => part.trimStart().startsWith(`${name}=`));
  const value = pair?.trim().slice(name.length + 1);
  return value && /^[\w-]{43}$/.test(value) ? value : null;
};

const cookie = (name: string, token: string, age: number, secure: boolean) => {
  return `${name}=${token}; Path=/api; Max-Age=${age}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
};

const respond = (status: number, payload?: unknown, headers: Record<string, string> = {}) => {
  const baseHeaders = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  };
  if (status === 204) return new Response(null, { status, headers: baseHeaders });
  return Response.json(payload, {
    status,
    headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
};

const validOrigin = (request: Request, url: URL) => {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  // Next can normalize localhost in the URL while preserving the original Host.
  return origin === `${url.protocol}//${request.headers.get("host") || url.host}`;
};

const readBody = async (request: Request): Promise<Record<string, unknown>> => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    throw new ApiError(415, "invalid_request");
  }
  const limit = 4096;
  if (Number(request.headers.get("content-length")) > limit)
    throw new ApiError(413, "invalid_request");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "invalid_request");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel().catch(() => {});
        throw new ApiError(413, "invalid_request");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "invalid_request");
  } finally {
    reader.releaseLock();
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // The endpoint returns the same error for malformed JSON and unusable fields.
  }
  throw new ApiError(400, "invalid_request");
};

interface VenueApiOptions {
  brand: Brand;
  store: GuestStore;
  secureCookies: boolean;
  reviewLink?: string | null;
  englishMenu?: string | null;
  polishMenu?: string | null;
  russianMenu?: string | null;
  ukrainianMenu?: string | null;
  arabicMenu?: string | null;
  wifiSsid?: string;
  wifiPassword?: string;
  wifiSecurity?: string;
  wifiHidden?: string;
  wallet: Wallet;
  googleWallet: ReturnType<typeof createGoogleWalletSigner>;
  env: Env;
  recoveryClock?: () => number;
  loyaltyProgram?: unknown;
}

type VenueHandler = (
  request: Request,
  url: URL,
  path: string,
  clientIP: string,
) => Promise<Response>;

const createVenueApi = ({
  brand,
  store,
  secureCookies,
  reviewLink,
  englishMenu,
  polishMenu,
  russianMenu,
  ukrainianMenu,
  arabicMenu,
  wifiSsid,
  wifiPassword,
  wifiSecurity,
  wifiHidden,
  wallet,
  googleWallet,
  env,
  recoveryClock,
  loyaltyProgram = null,
}: VenueApiOptions): VenueHandler => {
  const guestCookie = `papupay_${brand.id}_card`;
  const recovery = createWalletRecovery({
    env,
    brand,
    store: store.wallet,
    clock: recoveryClock,
    rateLimit: store.rateLimit,
  });
  const walletProtocol = createWalletProtocol({
    brand,
    store: store.wallet,
    wallet,
    recovery,
    readBody,
    respond,
  });
  const reviewUrl = brand.features.reviews ? configuredReviewLink(reviewLink) : null;
  const menuPdf: Partial<Record<"en" | "pl" | "ru" | "uk" | "ar", string | null>> = {
    en: configuredMenuPdf(englishMenu),
    pl: configuredMenuPdf(polishMenu),
    ru: configuredMenuPdf(russianMenu),
  };
  if (ukrainianMenu) menuPdf.uk = configuredMenuPdf(ukrainianMenu);
  if (arabicMenu) menuPdf.ar = configuredMenuPdf(arabicMenu);
  const wifi = brand.features.wifi
    ? configuredWifi(wifiSsid, wifiPassword, wifiSecurity, wifiHidden)
    : null;

  const guest = (request: Request) => store.guest(readCookie(request, guestCookie));

  return async function handle(request, url, path, clientIP) {
    const { method } = request;
    const secure = secureCookies || url.protocol === "https:";

    if (path === "/api/venue" && method === "GET") {
      return respond(200, {
        ...brand,
        reviewUrl,
        ...(brand.features.menu && Object.values(menuPdf).some(Boolean) ? { menuPdf } : {}),
        ...(wifi ? { wifi: wifi.settings } : {}),
        // The loyalty programme set up in the merchant dashboard: the rules new members join under.
        ...(brand.features.loyalty && loyaltyProgram ? { loyalty: loyaltyProgram } : {}),
      });
    }
    if (path === "/api/venue/feedback" && method === "POST") {
      if (!brand.features.feedback || !store.submitFeedback) throw new ApiError(404, "not_found");
      const { message } = await readBody(request);
      if (
        typeof message !== "string" ||
        !message.trim() ||
        message.includes("\0") ||
        message.trim().length > 1000
      )
        throw new ApiError(400, "invalid_message");
      if (!(await store.rateLimit("feedback", clientIP, false, { limit: 10, windowMs: 60_000 })))
        throw new ApiError(429, "too_many_requests");
      await store.submitFeedback(message.trim());
      return respond(201, { ok: true });
    }
    // Wallet's update protocol stays available to previously issued passes.
    if (!brand.features.loyalty && path.startsWith("/api/loyalty/"))
      throw new ApiError(404, "not_found");
    if (path === "/api/venue/wifi" && method === "GET") {
      return respond(200, { wifi: wifi ? { ...wifi.settings, password: wifi.password } : null });
    }
    // The web app's checkout simulation is gone; stamping happens at the dashboard's Counter.
    if (path === "/api/test" && method === "GET") return respond(200, { enabled: false });

    if (path === "/api/venue/review-click" && method === "POST") {
      if (reviewUrl) await store.countReviewClick();
      return respond(204);
    }
    if (path === "/api/loyalty/card" && ["GET", "POST"].includes(method)) {
      const current = await guest(request);
      if (current || method === "GET") return respond(200, { card: current });
      // Clients that showed the offer can pin it. Older App Clips omit this parameter.
      const version = url.searchParams.get("version");
      if (version !== null && !/^[1-9]\d{0,9}$/.test(version))
        throw new ApiError(400, "invalid_version");
      // Existing cards never consume this allowance. Give guests on one café Wi-Fi network room to join.
      const limit = clientIP === "unknown" ? 240 : 60;
      if (!(await store.rateLimit("join", clientIP, false, { limit, windowMs: 600_000 })))
        throw new ApiError(429, "too_many_requests");
      const token = privateToken();
      const card = await store.createGuest(
        token,
        Date.now() + guestLifetime * 1000,
        version === null ? undefined : Number(version),
      );
      return respond(
        201,
        { card },
        { "Set-Cookie": cookie(guestCookie, token, guestLifetime, secure) },
      );
    }
    if (path === "/api/loyalty/wallet" && method === "GET") {
      const card = await guest(request);
      const status = !(await wallet.available())
        ? "unconfigured"
        : card
          ? "ready"
          : "requires_card";
      return respond(200, {
        status,
        passUrl: status === "ready" ? `/api/v/${brand.id}/loyalty/apple-wallet.pkpass` : null,
        updatesEnabled: status !== "unconfigured" && Boolean(wallet.updateOrigin),
        recoveryEnabled: status !== "unconfigured" && (await walletProtocol.offersRecovery(card)),
        ...(googleWallet.available() ? { googleStatus: card ? "ready" : "requires_card" } : {}),
      });
    }
    if (path === "/api/loyalty/apple-wallet.pkpass" && ["GET", "HEAD"].includes(method)) {
      const card = await guest(request);
      if (!card) throw new ApiError(401, "card_required");
      return walletProtocol.issue(request, card);
    }
    if (path === "/api/loyalty/google-wallet" && method === "POST") {
      const card = await guest(request);
      if (!card) throw new ApiError(401, "card_required");
      let url: string | null;
      try {
        url = await googleWallet.issue(brand, card);
      } catch (error) {
        console.error("Google Wallet unavailable", (error as Error).message);
        throw new ApiError(503, "wallet_unavailable");
      }
      if (!url) throw new ApiError(503, "wallet_unconfigured");
      return respond(200, { url });
    }

    if (path.startsWith("/api/wallet/v1/")) return walletProtocol.handle(request, path);

    if (
      method === "POST" &&
      [
        "/api/loyalty/restore",
        "/api/loyalty/restore/preview",
        "/api/loyalty/restore/revoke",
      ].includes(path)
    ) {
      if (!recovery.enabled) throw new ApiError(503, "recovery_unavailable");
      if (path === "/api/loyalty/restore/revoke") {
        const card = await guest(request);
        if (!card) throw new ApiError(401, "card_required");
        await store.wallet.revoke(card.checkout);
        return respond(204);
      }
      const { token, expectedCurrentCode } = await readBody(request);
      const check = await recovery.validate(token, clientIP);
      if (check.limited) throw new ApiError(429, "too_many_attempts");
      if (!check.entry) throw new ApiError(401, "invalid_restore");
      if (path === "/api/loyalty/restore/preview") {
        const { code, stamps, goal } = (await store.wallet.card(check.entry))!;
        return respond(200, { code, stamps, goal, name: brand.name });
      }
      if (
        expectedCurrentCode !== undefined &&
        expectedCurrentCode !== ((await guest(request))?.code ?? null)
      ) {
        throw new ApiError(409, "membership_changed");
      }
      const session = privateToken();
      const card = await store.wallet.recover(
        check.entry.reference,
        check.entry.version,
        digest(session),
        Date.now() + guestLifetime * 1000,
      );
      if (!card) throw new ApiError(401, "invalid_restore");
      return respond(
        200,
        { card },
        { "Set-Cookie": cookie(guestCookie, session, guestLifetime, secure) },
      );
    }

    throw new ApiError(404, "not_found");
  };
};

export interface GuestApiOptions {
  /** A live venue's settings from the merchant dashboard, or null (src/merchant/guest-catalog.ts). */
  catalog: (id: string) => Promise<LiveVenue | null>;
  /** That venue's card store (src/merchant/cards/store.ts). */
  openStore: (venue: LiveVenue) => GuestStore;
  env?: Env;
  wallet?: Wallet;
  secureCookies?: boolean;
  recoveryClock?: () => number;
  /** Google Wallet API requests (tests replace it). */
  googleFetch?: typeof fetch;
}

export const createPapupayApi = (options: GuestApiOptions) => {
  const env = options.env ?? process.env;
  const { catalog, openStore } = options;
  if (!catalog || !openStore)
    throw new Error("The guest API needs the dashboard's venue catalog and card store.");
  const wallet = options.wallet ?? createWalletSigner(env);
  const googleWallet = createGoogleWalletSigner(env, options.googleFetch);

  // The catalog is asked on every request, so a save in the dashboard reaches
  // guests straight away; a venue's handler is rebuilt only when what guests
  // see has changed (its stamp).
  const services = new Map<string, { stamp: string; handle: VenueHandler }>();
  const service = async (id: string) => {
    const live = await catalog(id);
    if (!live) {
      services.delete(id);
      return null;
    }
    const cached = services.get(id);
    if (cached?.stamp === live.stamp) return cached.handle;
    const { settings } = live;
    const handle = createVenueApi({
      brand: guestBrand(settings),
      store: openStore(live),
      wallet,
      googleWallet,
      env,
      recoveryClock: options.recoveryClock,
      secureCookies: options.secureCookies ?? env.NODE_ENV === "production",
      reviewLink: settings.reviewUrl || null,
      englishMenu: settings.menuPdf?.en,
      polishMenu: settings.menuPdf?.pl,
      ukrainianMenu: settings.menuPdf?.uk,
      arabicMenu: settings.menuPdf?.ar,
      russianMenu: settings.menuPdf?.ru,
      wifiSsid: live.wifi?.ssid,
      wifiPassword: live.wifi?.password,
      wifiSecurity: live.wifi?.security,
      wifiHidden: live.wifi?.hidden,
      loyaltyProgram: live.loyalty,
    });
    services.set(id, { stamp: live.stamp, handle });
    return handle;
  };

  const resources = new Set(["venue", "loyalty", "wallet", "test"]);
  const clientIPHeader =
    env.VERCEL === "1" ? "x-vercel-forwarded-for" : env.PAPUPAY_TRUSTED_CLIENT_IP_HEADER;

  return {
    async handle(request: Request, { clientIP }: { clientIP?: string } = {}) {
      const url = new URL(request.url);
      const path = url.pathname;
      if (!path.startsWith("/api/")) return respond(404, { error: "not_found" });
      if (!["GET", "HEAD"].includes(request.method) && !validOrigin(request, url)) {
        return respond(403, { error: "invalid_origin" });
      }
      // Every guest request names its live dashboard venue explicitly.
      const parts = /^\/api\/v\/([^/]+)(\/.*)$/.exec(path);
      const id = parts?.[1];
      if (!id || !venueIdPattern.test(id)) return respond(404, { error: "venue_not_found" });
      const endpoint = `/api${parts![2]}`;
      if (!resources.has(endpoint.split("/")[2])) return respond(404, { error: "not_found" });
      // Only a trusted ingress may provide this header. Local requests and
      // self-hosted requests without one use a shared fallback bucket.
      const address =
        clientIP ?? (clientIPHeader ? request.headers.get(clientIPHeader)?.trim() : undefined);
      try {
        const handle = await service(id);
        if (!handle) return respond(404, { error: "venue_not_found" });
        return await handle(request, url, endpoint, address && isIP(address) ? address : "unknown");
      } catch (caught) {
        if (caught instanceof ApiError) return respond(caught.status, { error: caught.message });
        const error = caught as { code?: string; name?: string; message?: string };
        console.error("PapuPay venue request failed", error.code ?? error.name);
        if (
          /^(08|57P0[123]|ECONN|ETIMEDOUT|ENOTFOUND|P10)/.test(error.code ?? "") ||
          error.message === "Connection terminated due to connection timeout"
        ) {
          return respond(503, { error: "venue_service_unavailable" });
        }
        return respond(500, { error: "server_error" });
      }
    },
    close() {
      wallet.close();
    },
  };
};
