import assert from "node:assert/strict";
import { test } from "vitest";
import { configuredReviewLink, createPapupayApi } from "./api.ts";
import type { GuestStore, LiveVenue } from "./types.ts";

// The guest API serves venues from the merchant dashboard: `catalog` gives a
// live venue's settings, `openStore` its card store. No database here: venue
// information doesn't need one. Cards, Wallet and recovery are tested against
// PostgreSQL in src/merchant/cards/guest-api.db.test.ts.

const live = (overrides: Partial<Omit<LiveVenue, "stamp">> = {}): LiveVenue => {
  const value = {
    venueId: "00000000-0000-4000-8000-000000000001",
    settings: {
      id: "cafe-lumi",
      name: "Café Lumi",
      address: "Marszałkowska 1, Warszawa",
      mapUrl: null,
      logoUrl: "https://example.supabase.co/storage/v1/object/public/venue-assets/logo.png",
      photoUrl: "https://example.supabase.co/storage/v1/object/public/venue-assets/banner.jpg",
      theme: { motionTheme: "berry" },
      reviewUrl: "https://g.page/r/CQAexample123/review",
      menuPdf: {
        pl: "https://example.supabase.co/menu-pl.pdf",
        ar: "https://example.supabase.co/menu-ar.pdf",
        en: null,
        ru: null,
        uk: null,
      },
    },
    wifi: { ssid: "Lumi Guests", security: "WPA", password: "coffee-please", hidden: "false" },
    loyalty: { version: 2, stampsRequired: 8, reward: { pl: "darmowa kawa" } },
    ...overrides,
  };
  return { ...value, stamp: JSON.stringify(value) };
};

interface WifiInput {
  ssid: string;
  security: string;
  password: string;
  hidden?: string;
}

const storeStub = {
  wallet: {},
  rateLimit: async () => true,
  guest: async () => null,
  countReviewClick: async () => {},
} as unknown as GuestStore;

const api = (catalog: (id: string) => Promise<LiveVenue | null>) => {
  return createPapupayApi({
    env: { NODE_ENV: "test" },
    catalog,
    openStore: () => storeStub,
    wallet: {
      passTypeId: undefined,
      updateOrigin: null,
      available: async () => false,
      issue: async () => null,
      close() {},
    },
  });
};

const get = async (service: ReturnType<typeof api>, path: string) => {
  const response = await service.handle(new Request(`https://papupay.com${path}`));
  return { status: response.status, body: await response.json() };
};

test("a live dashboard venue is served from the catalog", async () => {
  const service = api(async (id) => (id === "cafe-lumi" ? live() : null));
  const { status, body } = await get(service, "/api/v/cafe-lumi/venue");
  assert.equal(status, 200);
  assert.equal(body.name, "Café Lumi");
  assert.equal(body.photoUrl.endsWith("/banner.jpg"), true);
  assert.equal(body.theme.motionTheme, "berry");
  assert.equal(body.theme.ink, "#64344e");
  assert.equal(body.reviewUrl, "https://g.page/r/CQAexample123/review");
  assert.equal(body.menuPdf.ar, "https://example.supabase.co/menu-ar.pdf");
  assert.equal(body.menuPdf.pl, "https://example.supabase.co/menu-pl.pdf");
  assert.deepEqual(body.wifi, { ssid: "Lumi Guests", security: "WPA", hidden: false });
  assert.equal(body.wifi.password, undefined, "the password only comes from /venue/wifi");
  assert.deepEqual(body.loyalty, { version: 2, stampsRequired: 8, reward: { pl: "darmowa kawa" } });

  const wifi = await get(service, "/api/v/cafe-lumi/venue/wifi");
  assert.equal(wifi.body.wifi.password, "coffee-please");
});

test("saves show up on the next request", async () => {
  let current = live();
  const service = api(async () => current);
  assert.equal((await get(service, "/api/v/cafe-lumi/venue")).body.name, "Café Lumi");
  current = live({ settings: { ...current.settings, name: "Café Lumi Mokotów" }, wifi: null });
  const { body } = await get(service, "/api/v/cafe-lumi/venue");
  assert.equal(body.name, "Café Lumi Mokotów");
  assert.equal(body.wifi, undefined);
});

test("venues that aren't live are not found", async () => {
  const service = api(async () => null);
  assert.equal((await get(service, "/api/v/cafe-lumi/venue")).status, 404);
  assert.equal((await get(service, "/api/v/corner-bakery/venue")).status, 404);
});

test("a venue with nothing uploaded gets no built-in fallbacks", async () => {
  const bare = live({
    settings: {
      ...live().settings,
      id: "corner-bakery",
      name: "Corner Bakery",
      address: "Marszałkowska 2, Warszawa",
      mapUrl: null,
      logoUrl: null,
      photoUrl: null,
      theme: { motionTheme: "retired-theme" },
    },
  });
  const service = api(async (id) => (id === "corner-bakery" ? bare : null));
  const { body } = await get(service, "/api/v/corner-bakery/venue");
  assert.equal(body.logoUrl, null);
  assert.equal(body.photoUrl, null);
  assert.equal(body.photoMotion, undefined);
  assert.equal(body.walletLocation, undefined);
  // An unknown theme name falls back to the default palette.
  assert.equal(body.theme.motionTheme, "default");
  // Every request names its venue; the old unscoped paths are gone.
  assert.equal((await get(service, "/api/venue")).status, 404);
});

test("malformed venue addresses never reach the catalog", async () => {
  const asked: string[] = [];
  const service = api(async (id) => {
    asked.push(id);
    return null;
  });
  for (const id of ["-", "cafe-", "%63afe", "cafe%2f..", "a".repeat(33)]) {
    assert.equal((await get(service, `/api/v/${id}/loyalty/card`)).status, 404, id);
  }
  assert.deepEqual(asked, []);
});

test("if the dashboard's database is down, guests get a 503", async () => {
  const service = api(async () => {
    throw Object.assign(new Error("down"), { code: "ECONNREFUSED" });
  });
  assert.equal((await get(service, "/api/v/cafe-lumi/venue")).status, 503);
});

test("the web app's checkout simulation and staff endpoints are gone", async () => {
  const service = api(async () => live());
  assert.deepEqual((await get(service, "/api/v/cafe-lumi/test")).body, { enabled: false });
  assert.equal((await get(service, "/api/v/cafe-lumi/test/stamp")).status, 404);
  assert.equal((await get(service, "/api/v/cafe-lumi/staff/session")).status, 404);
});

test("only Google review links and valid Wi-Fi settings reach guests", async () => {
  assert.equal(
    configuredReviewLink("https://g.page/r/example/review"),
    "https://g.page/r/example/review",
  );
  assert.equal(configuredReviewLink("https://g.page/r/example/review@fraud.test"), null);
  assert.equal(configuredReviewLink("https://g.page@fraud.test/r/example/review"), null);
  assert.equal(configuredReviewLink("http://g.page/r/example/review"), null);

  const wifi = (settings: WifiInput) =>
    api(async () => live({ wifi: { hidden: "false", ...settings } }));
  assert.deepEqual(
    (
      await get(
        wifi({ ssid: "ż".repeat(17), security: "WPA", password: "example-pass" }),
        "/api/v/cafe-lumi/venue/wifi",
      )
    ).body,
    { wifi: null },
  );
  assert.deepEqual(
    (
      await get(
        wifi({ ssid: "Test", security: "WPA", password: "secret\ntext" }),
        "/api/v/cafe-lumi/venue/wifi",
      )
    ).body,
    { wifi: null },
  );
  assert.deepEqual(
    (
      await get(
        wifi({ ssid: "Test", security: "WPA", password: "abc" }),
        "/api/v/cafe-lumi/venue/wifi",
      )
    ).body,
    { wifi: null },
  );
  assert.deepEqual(
    (
      await get(
        wifi({ ssid: "Open", security: "NOPASS", password: "", hidden: "false" }),
        "/api/v/cafe-lumi/venue/wifi",
      )
    ).body,
    {
      wifi: { ssid: "Open", security: "nopass", hidden: false, password: "" },
    },
  );
});

test("Sweeto's own artwork fills only the fields its dashboard leaves empty", async () => {
  const empty = {
    ...live().settings,
    id: "sweeto",
    name: "Sweeto",
    address: "",
    mapUrl: null,
    logoUrl: null,
    photoUrl: null,
    reviewUrl: null,
  };
  const bare = live({ settings: empty });
  const service = api(async (id) => (id === "sweeto" ? bare : null));
  const { body } = await get(service, "/api/v/sweeto/venue");
  assert.equal(body.logoUrl, "/assets/sweeto/logo-blue.png");
  assert.equal(body.logoWhiteUrl, "/assets/sweeto/logo-white.png");
  assert.equal(body.photoUrl, "/assets/sweeto/matylda-puddle.webp");
  assert.equal(body.photoMotion, "sauce-drip");
  assert.equal(body.address, "Puławska 246 / 8, Warszawa");
  assert.ok(body.walletLocation);
  assert.equal(body.menuFallback, "/assets/sweeto/menu.pdf");
  assert.match(body.reviewUrl, /^https:\/\/search\.google\.com\/local\/writereview/);

  // What the dashboard sets wins, and the cake's sauce animation stays with its own photo.
  const custom = live({
    settings: {
      ...empty,
      address: "Nowy Świat 1, Warszawa",
      logoUrl: live().settings.logoUrl,
      photoUrl: live().settings.photoUrl,
      reviewUrl: live().settings.reviewUrl,
    },
  });
  const configured = api(async (id) => (id === "sweeto" ? custom : null));
  const { body: own } = await get(configured, "/api/v/sweeto/venue");
  assert.equal(own.logoUrl, live().settings.logoUrl);
  assert.equal(own.logoWhiteUrl, null);
  assert.equal(own.photoUrl, live().settings.photoUrl);
  assert.equal(own.photoMotion, undefined);
  assert.equal(own.address, "Nowy Świat 1, Warszawa");
  assert.equal(own.walletLocation, undefined, "the pin belongs to Sweeto's own address");
  assert.equal(own.reviewUrl, live().settings.reviewUrl);
});
