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
  for (const [path, title] of [
    ["/go/cafe-lumi", "PapuPay"],
    ["/go/cafe-lumi/table", "PapuPay"],
    ["/go/cafe-lumi/menu", "PapuPay"],
    ["/go/cafe-lumi/counter", "PapuPay"],
    ["/v/cafe-lumi", "PapuPay"],
    ["/v/cafe-lumi/reviews", "PapuPay"],
    ["/v/cafe-lumi/feedback", "PapuPay"],
    ["/v/cafe-lumi/wifi", "PapuPay"],
    ["/v/another-venue", "PapuPay"],
  ]) {
    const response = await request(path, {
      headers: { "Accept-Language": "en" },
    });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, new RegExp(`<h1[^>]*>${title}</h1>`), path);
    assert.match(html, /app-clip-bundle-id=com\.papupay\.app\.Clip/, path);
    // A venue's home shows the PapuPay lockup while the app loads.
    if (["/go/cafe-lumi/table", "/v/cafe-lumi", "/v/another-venue"].includes(path)) {
      assert.match(html, /class="venue-bootstrap-lockup"/, path);
    }
  }

  for (const path of ["/v/cafe-lumi/wallet", "/v/cafe-lumi/restore"]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /venue-bootstrap/, path);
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
