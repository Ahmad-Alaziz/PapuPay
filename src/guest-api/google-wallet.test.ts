import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { test } from "vitest";
import { createGoogleWalletSigner, googleClassFor } from "./google-wallet.ts";
import { contrast, createLogoLoader, passColors, rgbOf } from "./wallet-branding.ts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = JSON.stringify({
  type: "service_account",
  client_email: "wallet@example.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
});
const env = {
  PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: account,
  PAPUPAY_GOOGLE_WALLET_ISSUER_ID: "3388000000012345",
};
const venue = {
  id: "cafe-lumi",
  name: "Café Lumi",
  logoUrl: "https://storage.example/venue-assets/logo.png",
  theme: { ink: "#173C2B" },
};
const card = { code: "TESTCARD", checkout: "pp_fixture_checkout", stamps: 2, goal: 6 };

interface Call {
  method: string;
  url: string;
  body?: unknown;
}
/** A stand-in for Google: OAuth tokens plus an in-memory store of loyalty classes. */
const fakeGoogle = () => {
  const classes = new Map<string, Record<string, unknown>>();
  const calls: Call[] = [];
  const fetchImpl = (async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });
    const json = (status: number, value: unknown) =>
      new Response(JSON.stringify(value), {
        status,
        headers: { "content-type": "application/json" },
      });
    if (url === "https://oauth2.googleapis.com/token") {
      const assertion = new URLSearchParams(String(init.body)).get("assertion")!;
      const [header, claims, signature] = assertion.split(".");
      assert.ok(
        verify(
          "RSA-SHA256",
          Buffer.from(`${header}.${claims}`),
          publicKey,
          Buffer.from(signature, "base64url"),
        ),
      );
      assert.equal(
        JSON.parse(Buffer.from(claims, "base64url").toString()).scope,
        "https://www.googleapis.com/auth/wallet_object.issuer",
      );
      return json(200, { access_token: "fixture-token", expires_in: 3600 });
    }
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture-token");
    const id = decodeURIComponent(url.split("/loyaltyClass/")[1] ?? "");
    if (method === "GET")
      return classes.has(id) ? json(200, classes.get(id)) : json(404, { error: "not found" });
    if (method === "POST") {
      classes.set(body.id, body);
      return json(200, body);
    }
    if (method === "PATCH") {
      classes.set(id, { ...classes.get(id), ...body });
      return json(200, classes.get(id));
    }
    return json(400, {});
  }) as typeof fetch;
  return { classes, calls, fetchImpl };
};

test("a venue's Google Wallet class carries its own name, logo and colour", () => {
  const wanted = googleClassFor("3388000000012345", venue, "https://papupay.com");
  assert.equal(wanted.id, "3388000000012345.papupay-venue-cafe-lumi");
  assert.equal(wanted.issuerName, "Café Lumi");
  assert.equal(wanted.programLogo.sourceUri.uri, venue.logoUrl);
  assert.equal(wanted.hexBackgroundColor, "#173c2b");
  // Without an uploaded logo, PapuPay's mark stands in (Google requires one).
  assert.equal(
    googleClassFor("3388000000012345", { id: "x", name: "X" }, "https://papupay.com").programLogo
      .sourceUri.uri,
    "https://papupay.com/apple-icon.png",
  );
});

test("saving a card creates the venue's class once, then only updates it when the venue changes", async () => {
  const google = fakeGoogle();
  const signer = createGoogleWalletSigner(env, google.fetchImpl);
  assert.equal(signer.available(), true);
  const url = await signer.issue(venue, card);
  const token = /^https:\/\/pay\.google\.com\/gp\/v\/save\/([\w.-]+)$/.exec(url!)![1];
  const object = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).payload
    .loyaltyObjects[0];
  assert.equal(object.classId, "3388000000012345.papupay-venue-cafe-lumi");
  assert.equal(google.classes.get(object.classId)!.issuerName, "Café Lumi");
  assert.deepEqual(
    google.calls.map(({ method }) => method),
    ["POST", "GET", "POST"],
  );

  // Nothing changed: no further Google calls.
  await signer.issue(venue, { ...card, code: "OTHERCARD" });
  assert.equal(google.calls.length, 3);

  // A rename in the dashboard updates the class on the next save.
  await signer.issue({ ...venue, name: "Café Lumi Mokotów" }, card);
  assert.equal(google.classes.get(object.classId)!.issuerName, "Café Lumi Mokotów");
  assert.equal(google.calls.at(-1)!.method, "PATCH");
});

test("fresh signers accept Google's localized-only program name and correct real drift", async () => {
  const google = fakeGoogle();
  const { programName, localizedProgramName, ...rest } = googleClassFor(
    env.PAPUPAY_GOOGLE_WALLET_ISSUER_ID,
    venue,
    "https://papupay.com",
  );
  const localized = {
    defaultValue: { kind: "walletobjects#translatedString", language: "en", value: programName },
    translatedValues: localizedProgramName.translatedValues.map((entry) => ({
      ...entry,
      kind: "walletobjects#translatedString",
    })),
  };
  const current = { ...rest, localizedProgramName: localized, reviewStatus: "APPROVED" };
  const save = () => createGoogleWalletSigner(env, google.fetchImpl).issue(venue, card);
  google.classes.set(rest.id, current);
  assert.ok(await save());
  assert.ok(await save());
  assert.deepEqual(
    google.calls.map(({ method }) => method),
    ["POST", "GET", "POST", "GET"],
  );
  for (const changed of [
    { ...current, programName: "Old name" },
    {
      ...current,
      localizedProgramName: {
        ...localized,
        defaultValue: { ...localized.defaultValue, value: "Old name" },
      },
    },
    {
      ...current,
      localizedProgramName: {
        ...localized,
        defaultValue: { ...localized.defaultValue, language: "de" },
      },
    },
  ]) {
    google.classes.set(rest.id, changed);
    assert.ok(await save());
    assert.equal(google.calls.at(-1)!.method, "PATCH");
    assert.deepEqual(google.classes.get(rest.id)!.localizedProgramName, localizedProgramName);
  }
});

test("Google Wallet is offered only with an issuer ID and a service account", async () => {
  assert.equal(
    createGoogleWalletSigner({ PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: account }).available(),
    false,
  );
  assert.equal(
    createGoogleWalletSigner({ PAPUPAY_GOOGLE_WALLET_ISSUER_ID: "3388000000012345" }).available(),
    false,
  );
  assert.equal(
    await createGoogleWalletSigner({ ...env, PAPUPAY_GOOGLE_WALLET_ISSUER_ID: "abc" }).issue(
      venue,
      card,
    ),
    null,
  );
});

test("pass logos are fetched only from the dashboard's storage", async () => {
  const requested: string[] = [];
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  const fetchImpl = (async (input: string | URL) => {
    requested.push(String(input));
    return new Response(png, { headers: { "content-type": "image/png" } });
  }) as typeof fetch;
  const load = createLogoLoader({ SUPABASE_URL: "https://storage.example" }, fetchImpl);
  assert.deepEqual(await load("https://storage.example/venue-assets/logo.png"), png);
  await load("https://storage.example/venue-assets/logo.png");
  for (const elsewhere of [
    "https://evil.example/logo.png",
    "http://storage.example/logo.png",
    "/assets/logo.png",
    "https://user@storage.example/x.png",
  ]) {
    assert.equal(await load(elsewhere), null, elsewhere);
  }
  assert.deepEqual(
    requested,
    ["https://storage.example/venue-assets/logo.png"],
    "cached, and nothing else fetched",
  );
  assert.equal(await createLogoLoader({}, fetchImpl)("https://storage.example/logo.png"), null);
});

test("pass labels stay readable on the venue's card colour", () => {
  for (const theme of [
    { ink: "#0c477b", accent: "#1765a8", background: "#fffcf7" },
    { ink: "#102e24", accent: "#ff9b66" },
    {},
  ]) {
    const { body, label, foreground } = passColors(theme);
    assert.ok(contrast(label, body) >= 3, JSON.stringify(theme));
    assert.ok(contrast(foreground, body) >= 4.5, JSON.stringify(theme));
  }
  assert.deepEqual(rgbOf("#ff9b66"), [255, 155, 102]);
});

test("Google demo credentials cannot issue a public card before publishing approval", async () => {
  const google = fakeGoogle();
  const production = { ...env, VERCEL_ENV: "production" };
  for (const published of [undefined, "false", "1"]) {
    const signer = createGoogleWalletSigner(
      { ...production, PAPUPAY_GOOGLE_WALLET_PUBLISHED: published },
      google.fetchImpl,
    );
    assert.deepEqual(signer.configurationProblems(), ["PAPUPAY_GOOGLE_WALLET_PUBLISHED"]);
    assert.equal(signer.available(), false);
    assert.equal(await signer.issue(venue, card), null);
  }
  assert.equal(google.calls.length, 0);
  const approved = createGoogleWalletSigner(
    { ...production, PAPUPAY_GOOGLE_WALLET_PUBLISHED: "true" },
    google.fetchImpl,
  );
  assert.equal(approved.available(), true);
  assert.ok(await approved.issue(venue, card));
});

test("issuer preflight reports only setting names and reads classes without creating one", async () => {
  const missing = createGoogleWalletSigner({
    PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: "invalid-secret",
  });
  assert.equal(await missing.checkAccess(), "configuration");
  assert.deepEqual(missing.configurationProblems(), [
    "PAPUPAY_GOOGLE_WALLET_ISSUER_ID",
    "PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON",
  ]);
  const { fetchImpl } = fakeGoogle();
  for (const status of [200, 403]) {
    const calls: string[] = [];
    const signer = createGoogleWalletSigner(env, async (url, params) => {
      if (String(url).includes("oauth2.googleapis.com")) return fetchImpl(url, params);
      calls.push((params?.method ?? "GET") + " " + String(url));
      return new Response("{}", { status });
    });
    assert.equal(await signer.checkAccess(), status === 200 ? "connected" : "permission");
    assert.deepEqual(calls, [
      "GET https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass?issuerId=" +
        env.PAPUPAY_GOOGLE_WALLET_ISSUER_ID +
        "&maxResults=1",
    ]);
  }
});
