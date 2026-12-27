import { generateKeyPairSync, randomBytes, randomUUID, verify } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The guest API (src/guest-api/api.ts) on the dashboard's catalog and card store,
// against PostgreSQL with the Prisma migrations applied:
//   PAPUPAY_CARDS_TEST_DATABASE_URL=postgresql://… npx vitest run src/merchant/cards
// Ported from the guest API's original tests. Skipped without the variable.
const url = process.env.PAPUPAY_CARDS_TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

interface Reply {
  status: number;
  // The assertions read JSON replies freely.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  cookie?: string;
  etag: string | null;
  contentType: string | null;
  setCookie: string | null;
}

interface VenueOptions {
  slug?: string;
  theme?: string;
  loyalty?: boolean;
}

interface RequestOptions {
  body?: unknown;
  method?: string;
  cookie?: string;
  origin?: string;
  headers?: Record<string, string>;
}

describe.skipIf(!url)("guest API on the card store (PostgreSQL)", () => {
  let db: typeof import("@/merchant/db").db;
  let createPapupayApi: typeof import("@/guest-api/api").createPapupayApi;
  let walletSerial: typeof import("@/guest-api/wallet").walletSerial;
  let liveGuestVenue: typeof import("@/merchant/guest-catalog").liveGuestVenue;
  let openCardStore: typeof import("./store").openCardStore;
  const slugs: Record<string, string> = {};
  const organizationIds: string[] = [];

  const venue = async (
    name: string,
    { slug, theme = "default", loyalty = true }: VenueOptions = {},
  ) => {
    const id =
      slug ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${randomBytes(3).toString("hex")}`;
    const organization = await db.organization.create({ data: { name, slug: id } });
    organizationIds.push(organization.id);
    const created = await db.venue.create({
      data: { organizationId: organization.id, slug: id, name, status: "LIVE" },
    });
    await db.venueSettings.create({ data: { venueId: created.id, themePreset: theme } });
    if (loyalty) {
      const program = await db.loyaltyProgram.create({
        data: {
          venueId: created.id,
          copy: { pl: { name, reward: "kawa", description: "" } },
          stampsRequired: 6,
          completedSteps: [],
        },
      });
      await db.loyaltyProgramVersion.create({
        data: {
          programId: program.id,
          version: 1,
          reward: { pl: "kawa" },
          stampsRequired: 6,
          earnMethod: "PER_PURCHASE",
          currency: "PLN",
          requireReceipt: false,
        },
      });
    }
    return { id: created.id, slug: id };
  };

  beforeAll(async () => {
    ({ db } = await import("@/merchant/db"));
    ({ createPapupayApi } = await import("@/guest-api/api"));
    ({ walletSerial } = await import("@/guest-api/wallet"));
    ({ liveGuestVenue } = await import("@/merchant/guest-catalog"));
    ({ openCardStore } = await import("./store"));
    // A fixed slug, so the Wallet serial and Google class ID below are predictable.
    // Loyalty versions can't be deleted, so a test database keeps it between runs.
    slugs.bakery =
      (await db.venue.findUnique({ where: { slug: "corner-bakery" } }))?.slug ??
      (await venue("Corner Bakery", { slug: "corner-bakery" })).slug;
    // The recovery test ends by tripping the rate limit; start clean.
    await db.loyaltyRateLimit.deleteMany({});
    slugs.berry = (await venue("Berry Counter", { theme: "berry" })).slug;
    slugs.forest = (await venue("Forest Counter", { theme: "forest" })).slug;
    slugs.empty = (await venue("No Loyalty", { loyalty: false })).slug;
  });

  afterAll(async () => {
    if (!db) return;
    await db.venue
      .deleteMany({ where: { organizationId: { in: organizationIds } } })
      .catch(() => {});
    await db.organization.deleteMany({ where: { id: { in: organizationIds } } }).catch(() => {});
    await db.$disconnect();
  });

  const start = (options: Partial<Parameters<typeof createPapupayApi>[0]> = {}) => {
    const api = createPapupayApi({
      env: {},
      catalog: liveGuestVenue,
      openStore: (live) => openCardStore(live.venueId),
      ...options,
    });
    return async function request(
      path: string,
      { body, method, cookie, origin, headers = {} }: RequestOptions = {},
    ): Promise<Reply> {
      const sent = new Headers(headers);
      if (cookie) sent.set("cookie", cookie);
      if (origin) sent.set("origin", origin);
      if (body && !sent.has("content-type")) sent.set("content-type", "application/json");
      const result = await api.handle(
        new Request(new URL(path, "http://papupay.test"), {
          headers: sent,
          method: method ?? (body ? "POST" : "GET"),
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        { clientIP: "127.0.0.1" },
      );
      const text = await result.text();
      return {
        status: result.status,
        data: text ? JSON.parse(text) : undefined,
        cookie: result.headers.get("set-cookie")?.split(";")[0],
        etag: result.headers.get("etag"),
        contentType: result.headers.get("content-type"),
        setCookie: result.headers.get("set-cookie"),
      };
    };
  };

  const stampCard = async (slug: string, checkout: string) => {
    const row = await db.venue.findUniqueOrThrow({ where: { slug } });
    await openCardStore(row.id).act(
      checkout,
      randomUUID(),
      { kind: "stamp" },
      { id: (await anyUser()).id, role: "STAFF" },
    );
  };
  let user: { id: string } | null = null;
  const anyUser = async () =>
    (user ??= await db.user.create({ data: { email: `guest-api-${randomUUID()}@example.test` } }));

  it("scopes guest notes and menu details to a live venue, applies switches and limits spam", async () => {
    const cafe = await venue("Experience");
    const api = start();
    const base = "/api/v/" + cafe.slug;
    const note = (message: string) => api(base + "/venue/feedback", { body: { message } });
    const dish = {
      id: randomUUID(),
      name: "Soup",
      description: "Tomato",
      priceMinor: 1875,
      currency: "EUR",
      category: "Zupy",
      translations: { en: { name: "", description: "", summary: "", category: "Soups" } },
      soldOut: true,
      photoId: null,
      allergens: "Milk",
      kcal: 225,
    };
    const where = { venueId: cafe.id };
    await db.venueSettings.update({
      where,
      data: {
        menuItems: [
          dish,
          {
            id: randomUUID(),
            name: "Tea",
            description: "",
            photoId: null,
            allergens: "",
            kcal: null,
          },
        ],
        wifiUrl: "https://wifi.example.com/",
        bannerMode: "cutout",
        reviewUrl: "https://g.page/r/abc/review",
      },
    });
    expect((await api(base + "/venue")).data).toMatchObject({
      menuItems: [
        {
          name: "Soup",
          kcal: 225,
          allergens: "Milk",
          photoUrl: null,
          priceMinor: 1875,
          currency: "EUR",
          category: "Zupy",
          translations: { en: { category: "Soups" } },
          soldOut: true,
        },
        { name: "Tea", priceMinor: null, currency: "PLN", soldOut: false },
      ],
      wifiUrl: "https://wifi.example.com/",
      bannerMode: "cutout",
    });
    await db.venueSettings.update({
      where,
      data: { menuItems: [{ ...dish, priceMinor: 1850, soldOut: false }] },
    });
    expect((await api(base + "/venue")).data.menuItems).toMatchObject([
      { priceMinor: 1850, soldOut: false },
    ]);
    expect((await note("   ")).status).toBe(400);
    expect((await note("x".repeat(1001))).status).toBe(400);
    expect((await note("  More vegan options  ")).status).toBe(201);
    expect(await db.venueFeedback.findMany({ where })).toMatchObject([
      { message: "More vegan options", venueId: cafe.id },
    ]);
    expect(JSON.stringify((await api(base + "/venue")).data)).not.toContain("More vegan");
    for (let i = 1; i < 10; i++) expect((await note("Tea")).status).toBe(201);
    expect((await note("Tea")).status).toBe(429);
    await db.venueSettings.update({
      where,
      data: {
        guestFeatures: {
          menu: false,
          loyalty: false,
          reviews: false,
          wifi: false,
          feedback: false,
        },
      },
    });
    const hidden = (await api(base + "/venue")).data;
    expect(hidden).toMatchObject({ menuItems: [], reviewUrl: null, wifiUrl: null });
    expect(hidden.loyalty).toBeUndefined();
    expect((await note("test")).status).toBe(404);
    expect((await api(base + "/loyalty/card", { method: "POST" })).status).toBe(404);
  });

  it("keeps each venue's cards apart, even with every cookie in one browser", async () => {
    const request = start();
    const bakery = (endpoint: string) => `/api/v/${slugs.bakery}${endpoint}`;
    const berry = (endpoint: string) => `/api/v/${slugs.berry}${endpoint}`;
    expect((await request(berry("/venue"))).data.theme.ink).toBe("#64344e");

    const a = await request(bakery("/loyalty/card"), { method: "POST" });
    const b = await request(berry("/loyalty/card"), { method: "POST" });
    expect(a.status).toBe(201);
    expect(a.cookie).toMatch(/^papupay_corner-bakery_card=/);
    expect(a.data.card.goal).toBe(6);
    expect((await request(berry("/loyalty/card"), { cookie: a.cookie })).data.card).toBeNull();
    const shared = `${a.cookie}; ${b.cookie}`;
    expect((await request(bakery("/loyalty/card"), { cookie: shared })).data).toEqual(a.data);
    expect((await request(berry("/loyalty/card"), { cookie: shared })).data).toEqual(b.data);
    // Joining again with a card keeps it; another API instance reads the same card.
    expect(
      (await start()(bakery("/loyalty/card"), { method: "POST", cookie: a.cookie })).data,
    ).toEqual(a.data);
  });

  it("keeps the offer and each member's terms tied to the published version", async () => {
    const request = start();
    const cafe = await venue("Club");
    const base = `/api/v/${cafe.slug}`;
    const join = (version: number) =>
      request(base + "/loyalty/card?version=" + version, { method: "POST" });
    const member = await join(1);
    expect(member.status).toBe(201);
    const original = member.data.card.rules;
    expect(original).toMatchObject({
      version: 1,
      reward: { pl: "kawa" },
      stampsRequired: 6,
      earnMethod: "PER_PURCHASE",
    });
    const program = await db.loyaltyProgram.update({
      where: { venueId: cafe.id },
      data: { copy: { pl: { name: "Club", reward: "herbata" } }, stampsRequired: 8 },
    });
    const offer = async () => (await request(base + "/venue")).data.loyalty;
    expect(await offer()).toMatchObject({ ...original, text: { pl: { reward: "kawa" } } });
    const updated = {
      version: 2,
      reward: { pl: "herbata" },
      stampsRequired: 8,
      earnMethod: "PER_AMOUNT" as const,
      amountPerStampMinor: 2500,
      currency: "PLN",
      requireReceipt: true,
      maxPerTransaction: 3,
      maxPerDay: 6,
      expiryMonths: 2,
    };
    await db.loyaltyProgramVersion.create({ data: { ...updated, programId: program.id } });
    expect(await offer()).toMatchObject({ ...updated, text: { pl: { reward: "herbata" } } });
    expect(await join(1)).toMatchObject({
      status: 409,
      data: { error: "loyalty_changed" },
      cookie: undefined,
    });
    expect((await join(2)).data.card.rules).toEqual(updated);
    const returning = await request(base + "/loyalty/card", { cookie: member.cookie });
    expect(returning.data.card.rules).toEqual(original);
    expect((await openCardStore(cafe.id).lookup(member.data.card.checkout)).rules).toEqual(
      original,
    );
  });

  it("distinguishes a saved font override from the preset font in the guest API", async () => {
    const request = start();
    const path = `/api/v/${slugs.forest}/venue`;
    const preset = await request(path);
    expect(preset.data.theme).toMatchObject({ motionTheme: "forest", font: "system" });
    expect(preset.data.theme).not.toHaveProperty("customFont");

    await db.venueSettings.updateMany({
      where: { venue: { slug: slugs.forest } },
      data: { font: "manrope" },
    });
    const saved = await request(path);
    expect(saved.data.theme).toMatchObject({
      motionTheme: "forest",
      font: "manrope",
      customFont: "manrope",
    });
  });

  it("can't create a card where no loyalty programme is set up", async () => {
    const result = await start()(`/api/v/${slugs.empty}/loyalty/card`, { method: "POST" });
    expect(result).toMatchObject({ status: 409, data: { error: "loyalty_unavailable" } });
    expect(result.cookie).toBeUndefined();
  });

  it("serves no Apple Wallet package without signing credentials", async () => {
    const request = start();
    const path = `/api/v/${slugs.bakery}/loyalty`;
    expect((await request(path + "/wallet")).data).toEqual({
      status: "unconfigured",
      passUrl: null,
      updatesEnabled: false,
      recoveryEnabled: false,
    });
    expect((await request(path + "/apple-wallet.pkpass")).status).toBe(401);
    const { cookie } = await request(path + "/card", { method: "POST" });
    const pass = await request(path + "/apple-wallet.pkpass", { cookie });
    expect(pass).toMatchObject({ status: 503, data: { error: "wallet_unconfigured" } });
  });

  it("issues a signed Google Wallet pass for the venue's own card", async () => {
    const directory = await mkdtemp(join(tmpdir(), "papupay-google-wallet-"));
    try {
      const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
      const credentialPath = join(directory, "service-account.json");
      const email = "wallet@example.iam.gserviceaccount.com";
      await writeFile(
        credentialPath,
        JSON.stringify({
          type: "service_account",
          client_email: email,
          private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
        }),
        { mode: 0o600 },
      );
      // Google's side: an access token, then each venue's class is created on first use.
      const classes = new Map<string, { issuerName: string }>();
      const googleFetch = (async (input: string | URL, init: RequestInit = {}) => {
        const url = String(input);
        const reply = (status: number, value: unknown) =>
          new Response(JSON.stringify(value), { status });
        if (url.endsWith("/token"))
          return reply(200, { access_token: "fixture", expires_in: 3600 });
        const id = decodeURIComponent(url.split("/loyaltyClass/")[1] ?? "");
        if ((init.method ?? "GET") === "GET")
          return classes.has(id) ? reply(200, classes.get(id)) : reply(404, {});
        const body = JSON.parse(String(init.body));
        classes.set(body.id ?? id, body);
        return reply(200, body);
      }) as typeof fetch;
      const request = start({
        env: {
          PAPUPAY_GOOGLE_WALLET_ISSUER_ID: "123456789012345",
          PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH: credentialPath,
        },
        googleFetch,
      });
      const base = `/api/v/${slugs.bakery}/loyalty`;
      expect((await request(`${base}/wallet`)).data.googleStatus).toBe("requires_card");
      expect((await request(`${base}/google-wallet`, { method: "POST" })).status).toBe(401);
      const guest = await request(`${base}/card`, { method: "POST" });
      expect(
        (
          await request(`${base}/google-wallet`, {
            cookie: guest.cookie,
            method: "POST",
            origin: "https://elsewhere.test",
          })
        ).status,
      ).toBe(403);
      // Without an issuer ID, Google Wallet isn't offered at all.
      const unconfigured = start({
        env: { PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH: credentialPath },
      });
      expect((await unconfigured(`${base}/wallet`)).data.googleStatus).toBeUndefined();

      const issued = await request(`${base}/google-wallet`, {
        cookie: guest.cookie,
        method: "POST",
      });
      expect(issued.status).toBe(200);
      const token = /^https:\/\/pay\.google\.com\/gp\/v\/save\/([\w.-]+)$/.exec(
        issued.data.url,
      )![1];
      const [header, claims, signature] = token.split(".");
      expect(
        verify(
          "RSA-SHA256",
          Buffer.from(`${header}.${claims}`),
          publicKey,
          Buffer.from(signature, "base64url"),
        ),
      ).toBe(true);
      const pass = JSON.parse(Buffer.from(claims, "base64url").toString()).payload
        .loyaltyObjects[0];
      expect(pass).toMatchObject({
        id: `123456789012345.papupay-${walletSerial({ id: "corner-bakery" }, guest.data.card)}`,
        classId: "123456789012345.papupay-venue-corner-bakery",
        accountId: guest.data.card.code,
        barcode: {
          type: "QR_CODE",
          value: guest.data.card.checkout,
          alternateText: guest.data.card.code,
        },
      });

      const forest = await request(`/api/v/${slugs.forest}/loyalty/card`, { method: "POST" });
      const forestPass = await request(`/api/v/${slugs.forest}/loyalty/google-wallet`, {
        cookie: forest.cookie,
        method: "POST",
      });
      const forestObject = JSON.parse(
        Buffer.from(
          /save\/([\w.-]+)$/.exec(forestPass.data.url)![1].split(".")[1],
          "base64url",
        ).toString(),
      ).payload.loyaltyObjects[0];
      // Every venue gets its own class, named after it, with no setup.
      expect(forestObject.classId).toBe(`123456789012345.papupay-venue-${slugs.forest}`);
      expect(classes.get("123456789012345.papupay-venue-corner-bakery")?.issuerName).toBe(
        "Corner Bakery",
      );
      expect(classes.get(forestObject.classId)?.issuerName).toBe("Forest Counter");
      expect(forestObject.merchantLocations).toBeUndefined();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("runs Apple's update protocol: registration, update tags and fresh passes after a stamp", async () => {
    const passTypeId = "pass.test.papupay";
    const wallet = {
      passTypeId,
      updateOrigin: "https://wallet.example.test",
      available: async () => true,
      issue: async (_brand: unknown, card: unknown, profile: unknown) =>
        Buffer.from(JSON.stringify({ card, profile })),
      deliver: async () => {
        throw new Error("No APNs in tests");
      },
      close() {},
    };
    const request = start({ wallet });
    const base = `/api/v/${slugs.bakery}`;
    const guest = await request(base + "/loyalty/card", { method: "POST" });
    const header = { cookie: guest.cookie };
    const info = await request(base + "/loyalty/wallet", header);
    expect(info.data).toMatchObject({ updatesEnabled: true, recoveryEnabled: false });
    const first = await request(info.data.passUrl, header);
    expect(first.contentType).toBe("application/vnd.apple.pkpass");
    expect(first.data.profile.webServiceURL).toBe("https://wallet.example.test" + base + "/wallet");
    expect(first.data.profile.authenticationToken).not.toBe(guest.data.card.checkout);

    const serial = walletSerial({ id: "corner-bakery" }, guest.data.card);
    const v1 = base + "/wallet/v1";
    const registrationList = `${v1}/devices/device-fixture/registrations/${passTypeId}`;
    const registration = `${registrationList}/${serial}`;
    const latest = `${v1}/passes/${passTypeId}/${serial}`;
    const credentials = { authorization: `ApplePass ${first.data.profile.authenticationToken}` };
    const registrationBody = { pushToken: "ab".repeat(32) };
    expect((await request(registration, { ...header, body: registrationBody })).status).toBe(401);
    expect(
      (await request(registration, { headers: credentials, body: registrationBody })).status,
    ).toBe(201);
    expect(
      (await request(registration, { headers: credentials, body: registrationBody })).status,
    ).toBe(200);
    const initial = await request(registrationList);
    expect(initial.data.serialNumbers).toEqual([serial]);
    expect(
      (await request(registrationList + `?passesUpdatedSince=${initial.data.lastUpdated}`)).status,
    ).toBe(204);
    expect(
      (await request(latest, { headers: { ...credentials, "if-none-match": first.etag! } })).status,
    ).toBe(304);

    await stampCard(slugs.bakery, guest.data.card.checkout);
    const updates = await request(
      registrationList + `?passesUpdatedSince=${initial.data.lastUpdated}`,
    );
    expect(updates.data.serialNumbers).toEqual([serial]);
    expect(Number(updates.data.lastUpdated)).toBeGreaterThan(Number(initial.data.lastUpdated));
    expect(
      (
        await request(latest, {
          headers: { authorization: `ApplePass ${guest.data.card.checkout}` },
        })
      ).status,
    ).toBe(401);
    const replacement = await request(latest, { headers: credentials });
    expect(replacement.data.card.stamps).toBe(1);
    expect(replacement.etag).not.toBe(first.etag);
    expect((await request(registration, { headers: credentials, method: "DELETE" })).status).toBe(
      200,
    );
    expect((await request(registrationList)).status).toBe(204);
  });

  it("restores a card from the link in its Apple pass, once, and not after it's revoked or expired", async () => {
    let now = Date.now();
    const passTypeId = "pass.test.papupay";
    const request = start({
      env: {
        PAPUPAY_RECOVERY_SECRET: "non-production-recovery-fixture-987654321",
        PAPUPAY_WALLET_RECOVERY_ORIGIN: "https://wallet.example.test",
      },
      recoveryClock: () => now,
      wallet: {
        passTypeId,
        updateOrigin: "https://wallet.example.test",
        available: async () => true,
        issue: async (_brand: unknown, card: unknown, profile: unknown) =>
          Buffer.from(JSON.stringify({ card, profile })),
        close() {},
      },
    });
    const base = `/api/v/${slugs.bakery}`;
    const owner = await request(base + "/loyalty/card", { method: "POST" });
    const info = await request(base + "/loyalty/wallet", { cookie: owner.cookie });
    expect(info.data.recoveryEnabled).toBe(true);
    const issued = await request(info.data.passUrl, { cookie: owner.cookie });
    const { recoveryUrl, authenticationToken } = issued.data.profile;
    const token = new URL(recoveryUrl).hash.slice("#token=".length);
    const body = { token };

    const preview = await request(base + "/loyalty/restore/preview", { body });
    expect(preview.data).toEqual({
      code: owner.data.card.code,
      stamps: 0,
      goal: 6,
      name: "Corner Bakery",
    });
    expect(preview.cookie).toBeUndefined();
    expect((await request(`/api/v/${slugs.berry}/loyalty/restore/preview`, { body })).status).toBe(
      401,
    );

    // A pass keeps the recovery link it was issued with across updates.
    await stampCard(slugs.bakery, owner.data.card.checkout);
    const serial = walletSerial({ id: "corner-bakery" }, owner.data.card);
    const updated = await request(`${base}/wallet/v1/passes/${passTypeId}/${serial}`, {
      headers: { authorization: `ApplePass ${authenticationToken}` },
    });
    expect(updated.data.profile.recoveryUrl).toBe(recoveryUrl);

    const other = await request(base + "/loyalty/card", { method: "POST" });
    const changed = await request(base + "/loyalty/restore", {
      cookie: other.cookie,
      body: { token, expectedCurrentCode: null },
    });
    expect(changed.status).toBe(409);
    const recovered = await request(base + "/loyalty/restore", {
      body: { token, expectedCurrentCode: null },
    });
    expect(recovered.data.card.code).toBe(owner.data.card.code);
    expect(recovered.data.card.stamps).toBe(1);
    expect(recovered.cookie).not.toBe(owner.cookie);
    expect(recovered.setCookie).toMatch(/HttpOnly; SameSite=Strict/);

    expect(
      (
        await request(base + "/loyalty/restore/revoke", {
          method: "POST",
          cookie: recovered.cookie,
        })
      ).status,
    ).toBe(204);
    expect((await request(base + "/loyalty/restore", { body })).status).toBe(401);
    expect(
      (await request(info.data.passUrl, { cookie: owner.cookie })).data.profile.recoveryUrl,
    ).toBeUndefined();

    const second = await request(base + "/loyalty/card", { method: "POST" });
    expect(
      (await request(info.data.passUrl, { cookie: second.cookie })).data.profile.recoveryUrl,
    ).toBeTruthy();
    now += 366 * 24 * 60 * 60 * 1000;
    expect(
      (await request(info.data.passUrl, { cookie: second.cookie })).data.profile.recoveryUrl,
    ).toBeUndefined();
    // Twelve failed attempts per client are allowed, then the thirteenth is refused.
    for (let attempt = 0; attempt < 12; attempt++) {
      expect(
        (await request(base + "/loyalty/restore/preview", { body: { token: "invalid" } })).status,
      ).toBe(401);
    }
    expect(
      (await request(base + "/loyalty/restore/preview", { body: { token: "invalid" } })).status,
    ).toBe(429);
  });

  it("reports recovery as unavailable without changing the session when it isn't configured", async () => {
    const request = start();
    const owner = await request(`/api/v/${slugs.bakery}/loyalty/card`, { method: "POST" });
    for (const action of ["restore/preview", "restore"]) {
      const response = await request(`/api/v/${slugs.bakery}/loyalty/${action}`, {
        body: { token: "unused" },
        cookie: owner.cookie,
      });
      expect(response).toMatchObject({ status: 503, data: { error: "recovery_unavailable" } });
      expect(response.cookie).toBeUndefined();
    }
  });
});
