import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.PAPUPAY_BASE_URL ?? "http://localhost:3000";
const request = (path, options) => fetch(new URL(path, origin), { ...options, redirect: "manual" });

test("marketing locale detection still works", async () => {
  const polish = await request("/", {
    headers: { "Accept-Language": "pl-PL, en;q=0.5" },
  });
  assert.equal(polish.status, 307);
  assert.equal(new URL(polish.headers.get("location"), origin).pathname, "/pl");

  const english = await request("/", {
    headers: { Cookie: "NEXT_LOCALE=en", "Accept-Language": "pl" },
  });
  assert.equal(english.status, 307);
  assert.equal(new URL(english.headers.get("location"), origin).pathname, "/en");

  const arabic = await request("/", { headers: { "Accept-Language": "ar-SA, en;q=0.5" } });
  assert.equal(new URL(arabic.headers.get("location"), origin).pathname, "/ar");
  for (const locale of ["en", "pl", "ar"]) {
    const landing = await request(`/${locale}`);
    assert.equal(landing.status, 200);
    const html = await landing.text();
    if (locale === "ar") assert.match(html, /<html[^>]+dir="rtl"/);
    assert.match(html, new RegExp(`<html[^>]+lang="${locale}"`));
  }
});

test("the business-card QR opens a stand-alone web demo without a live venue redirect", async () => {
  const response = await request("/showcase", { headers: { "Accept-Language": "en" } });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Café Papaya/);
  assert.match(html, /href="\/pl#contact"/);
  assert.doesNotMatch(html, /app-clip-bundle-id|href="\/(?:go|v|api\/v)\//);
});

test("venue QR and page links render the browser fallback while the app loads", async () => {
  for (const [path, screen] of [
    ["/go/cafe-lumi", "home"],
    ["/go/cafe-lumi/table", "home"],
    ["/go/cafe-lumi/menu", "menu"],
    ["/go/cafe-lumi/counter", "card"],
    ["/v/cafe-lumi", "home"],
    ["/v/cafe-lumi/card", "card"],
    ["/v/cafe-lumi/menu", "menu"],
    ["/v/cafe-lumi/wallet", "wallet"],
    ["/v/cafe-lumi/restore", "restore"],
    ["/v/cafe-lumi/reviews", "reviews"],
    ["/v/cafe-lumi/feedback", "feedback"],
    ["/v/cafe-lumi/wifi", "wifi"],
    ["/v/another-venue", "home"],
  ]) {
    const response = await request(path, {
      headers: { "Accept-Language": "en" },
    });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /<h1[^>]*>PapuPay<\/h1>/, path);
    assert.match(html, /app-clip-bundle-id=com\.papupay\.app\.Clip/, path);
    assert.match(html, new RegExp(`class="venue-bootstrap" data-screen="${screen}"`), path);
    assert.match(html, /role="status"/, path);
    assert.match(html, /<noscript>/, path);
    assert.doesNotMatch(html, /papu-launch-film/, path);
    if (screen === "menu") assert.match(html, /venue-skeleton-grid/, path);
    if (screen === "card") assert.match(html, /guest-skeleton-pass/, path);
    if (screen === "home") assert.match(html, /venue-skeleton-cover/, path);
  }
  // The web app's checkout simulation is gone; stamping happens at the dashboard's Counter.
  assert.equal((await request("/v/cafe-lumi/test")).status, 404);

  assert.equal((await request("/go/cafe-lumi/unknown")).status, 404);
});

test("there is no venue-less app page: /app and /clip are not found", async () => {
  for (const path of ["/app", "/app.html", "/clip", "/clip.html"]) {
    let response = await request(path, { headers: { "Accept-Language": "en" } });
    // Unknown paths get the marketing locale prefix first, then the 404 page.
    if (response.status === 307) {
      response = await request(new URL(response.headers.get("location"), origin).pathname);
    }
    assert.equal(response.status, 404, path);
  }
});

test("Apple receives the app and App Clip association file as JSON", async () => {
  const response = await request("/.well-known/apple-app-site-association");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json\b/);
  const { appclips, applinks } = await response.json();
  assert.ok(appclips.apps.includes("5W4JVD497D.com.papupay.app.Clip"));
  const app = applinks.details.find(({ appIDs }) => appIDs.includes("5W4JVD497D.com.papupay.app"));
  // Only venue links open the app; there is no venue-less /app entry.
  assert.ok(!app?.components.some((component) => component["/"] === "/app"));
  for (const path of ["/go/*", "/v/*"]) {
    assert.ok(
      app?.components.some((component) => component["/"] === path),
      path,
    );
  }
});
