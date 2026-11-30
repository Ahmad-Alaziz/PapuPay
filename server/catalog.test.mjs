import assert from "node:assert/strict";
import test from "node:test";
import { createPapupayApi } from "./api.mjs";

// Venues from the merchant dashboard reach the guest API through options.catalog.
// No database here: venue information doesn't need one.

const live = (overrides = {}) => {
  const value = {
    settings: {
      id: "cafe-lumi",
      name: "Café Lumi",
      address: "Marszałkowska 1, Warszawa",
      mapUrl: null,
      logoUrl: "https://example.supabase.co/storage/v1/object/public/venue-assets/logo.png",
      logoWhiteUrl: null,
      photoUrl: "https://example.supabase.co/storage/v1/object/public/venue-assets/banner.jpg",
      photoMotion: null,
      theme: { motionTheme: "berry" },
      reviewUrl: "https://g.page/r/CQAexample123/review",
      menuPdf: { pl: "https://example.supabase.co/menu-pl.pdf", en: null, ru: null, uk: null },
    },
    wifi: { ssid: "Lumi Guests", security: "WPA", password: "coffee-please", hidden: "false" },
    loyalty: { version: 2, stampsRequired: 8, reward: { pl: "darmowa kawa" } },
    ...overrides,
  };
  return { ...value, stamp: JSON.stringify(value) };
};

function api(catalog) {
  return createPapupayApi({ env: { NODE_ENV: "test" }, catalog, wallet: { available: async () => false, close() {} } });
}

const get = async (service, path) => {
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
  assert.equal(body.reviewUrl, "https://g.page/r/CQAexample123/review");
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

test("venues that aren't live are not found, built-in venues still work", async () => {
  const service = api(async () => null);
  assert.equal((await get(service, "/api/v/cafe-lumi/venue")).status, 404);
  const sweeto = await get(service, "/api/v/sweeto/venue");
  assert.equal(sweeto.status, 200);
  assert.equal(sweeto.body.name, "Sweeto");
});

test("if the dashboard's database is down, built-in venues still load", async () => {
  const service = api(async () => {
    throw Object.assign(new Error("down"), { code: "ECONNREFUSED" });
  });
  assert.equal((await get(service, "/api/v/sweeto/venue")).status, 200);
  assert.equal((await get(service, "/api/v/cafe-lumi/venue")).status, 503);
});
