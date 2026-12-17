import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { promisify } from "node:util";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import {
  buildPassArchive,
  buildStorePassFiles,
  signManifest,
  storePassDocument,
} from "./wallet.ts";
import { guestBrand } from "./venues.ts";
import type { VenueSettings } from "./types.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- the assertions read pass JSON and the file map freely */
type Loose = any;
// The builders, typed loosely for reading their output in assertions.
const passDocument = storePassDocument as (...args: Parameters<typeof storePassDocument>) => Loose;
const passFiles = buildStorePassFiles as (
  ...args: Parameters<typeof buildStorePassFiles>
) => Promise<Map<string, Loose>>;

const openssl = promisify(execFile);
const brand = {
  id: "berry-counter",
  name: "Berry Counter",
  theme: { ink: "#64344e", background: "#fff8fb", accent: "#98546d" },
};
const card = { checkout: "pp_fixture_checkout_identifier", code: "TESTCARD", stamps: 2, goal: 6 };
const config = {
  passTypeId: "pass.test.papupay",
  teamId: "TESTTEAM01",
  origin: "https://example.test",
};

test("a pass carries the venue's storefront pin only when the dashboard has a valid one", () => {
  const pin = { latitude: 52.1720425, longitude: 21.0185431 };
  const locations = (entry: Record<string, unknown>) =>
    passDocument(
      guestBrand({ id: "cafe-lumi", name: "Café Lumi", ...entry } as VenueSettings),
      card,
      config,
    ).locations;
  assert.equal(locations({}), undefined, "no venue has a built-in pin");
  assert.deepEqual(locations({ walletLocation: pin }), [
    { ...pin, relevantText: "You can collect stamps here." },
  ]);
  for (const walletLocation of [
    null,
    {},
    { latitude: "0", longitude: 10 },
    { latitude: NaN, longitude: 1 },
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: -181 },
  ]) {
    assert.equal(locations({ walletLocation }), undefined);
  }
});

test("the Wallet pass is the venue's: its name, colours and progress, with the original checkout code", () => {
  const pass = passDocument(brand, card, config);
  assert.equal(pass.organizationName, "Berry Counter");
  // No logo uploaded: the venue's name is the header text.
  assert.equal(pass.logoText, "Berry Counter");
  assert.equal(passDocument(brand, card, config, {}, { hasLogo: true }).logoText, undefined);
  assert.equal(pass.description, "Loyalty card · Berry Counter");
  // The card is the venue's dark ink with its light paper as text.
  assert.equal(pass.backgroundColor, "rgb(100, 52, 78)");
  assert.equal(pass.foregroundColor, "rgb(255, 248, 251)");
  assert.equal(pass.storeCard.primaryFields, undefined);
  assert.deepEqual(pass.storeCard.secondaryFields, [
    { key: "venue", label: "Collect at", value: brand.name },
    { key: "remaining", label: "Reward in", value: "4 stamps" },
  ]);
  assert.deepEqual(pass.barcodes[0], {
    format: "PKBarcodeFormatQR",
    message: card.checkout,
    messageEncoding: "iso-8859-1",
    altText: card.code,
  });
  assert.deepEqual(pass.featuredActions, [
    {
      identifier: "open-membership",
      type: "membershipBenefits",
      url: "https://example.test/v/berry-counter/card",
    },
  ]);
  assert.deepEqual(pass.associatedStoreIdentifiers, [6826778125]);
  assert.equal(pass.appLaunchURL, pass.featuredActions[0].url);
  assert.equal(
    pass.storeCard.backFields[0].attributedValue,
    '<a href="https://example.test/v/berry-counter/card">Open my card</a>',
  );
  assert.equal(
    pass.storeCard.backFields.find(({ key }: Loose) => key === "balanceSource").label,
    "Balance when saved",
  );
  assert.equal(pass.serialNumber, passDocument(brand, { ...card, stamps: 3 }, config).serialNumber);
  assert.notEqual(
    pass.serialNumber,
    passDocument({ ...brand, id: "forest-counter" }, card, config).serialNumber,
  );
  assert.equal(pass.sharingProhibited, undefined);
  const recovery = passDocument(brand, card, config, {
    recoveryUrl: "https://example.test/v/berry-counter/restore#token=fixture",
  });
  assert.equal(recovery.sharingProhibited, true);
  assert.match(recovery.storeCard.backFields[0].attributedValue, /#token=fixture/);
  const live = passDocument(brand, card, config, {
    webServiceURL: "https://example.test/api/v/berry-counter/wallet",
    authenticationToken: "fixture",
  });
  assert.equal(live.authenticationToken, "fixture");
  assert.equal(
    live.storeCard.backFields.find(({ key }: Loose) => key === "balanceSource").label,
    "Live balance",
  );
  assert.equal(live.serialNumber, pass.serialNumber);
  assert.equal(
    passDocument(brand, { ...card, stamps: 0, goal: 9 }, config).storeCard.secondaryFields[1].value,
    "9 stamps",
  );
  assert.equal(
    passDocument(brand, { ...card, stamps: 8, goal: 9 }, config).storeCard.secondaryFields[1].value,
    "1 stamp",
  );
  assert.deepEqual(
    passDocument(brand, { ...card, stamps: 9, goal: 9 }, config).storeCard.secondaryFields[1],
    { key: "reward", label: "Reward", value: "Ready" },
  );
});

test("Wallet bundles native-size artwork and localized terms and recovery links", async () => {
  const recoveryUrl = "https://example.test/v/berry-counter/restore#token=fixture";
  const files = await passFiles(brand, card, config, { recoveryUrl });
  assert.equal(files.has("logo.png"), false, "no venue logo: the name is shown as text instead");
  for (const [image, width, height] of [
    ["icon", 38, 38],
    ["strip", 375, 144],
  ] as const) {
    for (const scale of [1, 2, 3]) {
      const png = files.get(`${image}${scale === 1 ? "" : `@${scale}x`}.png`);
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(png.readUInt32BE(16), width * scale);
      assert.equal(png.readUInt32BE(20), height * scale);
    }
  }
  const polish = files.get("pl.lproj/pass.strings").toString("utf16le");
  assert.match(polish, /"Reward in" = "Do nagrody"/);
  assert.match(polish, /"4 stamps" = "4 pieczątki"/);
  assert.match(polish, /"Balance when saved" = "Stan przy zapisie"/);
  assert.match(polish, /"Loyalty card · Berry Counter" = "Karta lojalnościowa · Berry Counter"/);
  assert.ok(polish.includes(JSON.stringify(`<a href="${recoveryUrl}">Otwórz moją kartę</a>`)));
  assert.ok(files.get("en.lproj/pass.strings"));
  assert.match(
    files.get("ru.lproj/pass.strings").toString("utf16le"),
    /"Reward in" = "До награды"/,
  );
  const arabic = files.get("ar.lproj/pass.strings").toString("utf16le");
  assert.match(arabic, /"Loyalty card · Berry Counter" = "بطاقة الولاء · Berry Counter"/);
  assert.match(arabic, /"4 stamps" = "4 أختام"/);
  const ukrainian = files.get("uk.lproj/pass.strings").toString("utf16le");
  assert.match(ukrainian, /"4 stamps" = "4 штампи"/);
  assert.match(ukrainian, /"Reward in" = "До винагороди"/);
});

test("live passes announce the new stamp balance on the lock screen; saved copies don't", async () => {
  const live = { webServiceURL: "https://example.test/", authenticationToken: "fixture" };
  for (const stamps of [0, 1, 6]) {
    const pass = passDocument(brand, { ...card, goal: 6, stamps }, config, live);
    assert.deepEqual(
      pass.storeCard.backFields.find((field: Loose) => field.key === "stamps"),
      {
        key: "stamps",
        label: "Stamp balance",
        value: `${stamps} / 6`,
        changeMessage: "Stamp balance: %@.",
      },
    );
  }
  const files = await passFiles(brand, card, config, live);
  for (const [lang, message] of [
    ["pl", "Stan pieczątek: %@."],
    ["ru", "Отметки: %@."],
  ]) {
    assert.ok(
      files
        .get(`${lang}.lproj/pass.strings`)
        .toString("utf16le")
        .includes(`"Stamp balance: %@." = "${message}"`),
    );
  }
  const saved = passDocument(brand, card, config);
  assert.equal(saved.storeCard.backFields.find((f: Loose) => f.key === "stamps").value, "2 / 6");
  assert.ok(!JSON.stringify(saved).includes("changeMessage"));
});

test("a venue's white logo becomes the pass logo and icon; its colours tint the stamp strip", async () => {
  const logo = await sharp({
    create: {
      width: 400,
      height: 100,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  const plain = await passFiles(brand, card, config);
  const branded = await passFiles(brand, card, config, {}, { logo });
  for (const [scale, suffix] of [
    [1, ""],
    [2, "@2x"],
    [3, "@3x"],
  ] as const) {
    const header = branded.get(`logo${suffix}.png`);
    // 400 × 100 fits 160 × 50 points as 160 × 40.
    assert.deepEqual([header.readUInt32BE(16), header.readUInt32BE(20)], [160 * scale, 40 * scale]);
    const icon = branded.get(`icon${suffix}.png`);
    assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [38 * scale, 38 * scale]);
    // The icon's corner is the venue's card colour.
    const corner = await sharp(icon)
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    assert.deepEqual([...corner], [100, 52, 78]);
  }
  assert.equal(JSON.parse(branded.get("pass.json")).logoText, undefined);
  assert.notDeepEqual(plain.get("icon.png"), branded.get("icon.png"));
  // An unreadable upload is skipped rather than breaking the pass.
  const broken = await passFiles(brand, card, config, {}, { logo: Buffer.from("not an image") });
  assert.equal(JSON.parse(broken.get("pass.json")).logoText, "Berry Counter");
  // Two venues with different themes get differently coloured strips.
  const forest = await passFiles(
    {
      id: "forest-counter",
      name: "Forest Counter",
      theme: { ink: "#173c2b", background: "#f7faf4", accent: "#3d735a", surface: "#e2ede4" },
    },
    card,
    config,
  );
  assert.notDeepEqual(plain.get("strip@2x.png"), forest.get("strip@2x.png"));
});

test("ZIP package hashes exactly the source files and passes the same manifest to the signer", async () => {
  const pass = Buffer.from('{"formatVersion":1}');
  const icon = Buffer.from("fake-icon-for-archive-test");
  const source = new Map([
    ["pass.json", pass],
    ["icon.png", icon],
  ]);
  let signed: Buffer | undefined;
  const signature = Buffer.from([0x30, 0x00]);
  const zip = await buildPassArchive(source, async (manifest) => {
    signed = manifest;
    return signature;
  });
  const entries = new Map();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const size = zip.readUInt32LE(offset + 18);
    const length = zip.readUInt16LE(offset + 26);
    const name = zip.subarray(offset + 30, offset + 30 + length).toString();
    const data = zip.subarray(offset + 30 + length, offset + 30 + length + size);
    assert.equal(zip.readUInt32LE(offset + 14), crc32(data));
    entries.set(name, data);
    offset += 30 + length + size;
  }
  assert.equal(zip.readUInt32LE(offset), 0x02014b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.deepEqual(entries.get("pass.json"), pass);
  assert.deepEqual(entries.get("icon.png"), icon);
  assert.deepEqual(entries.get("manifest.json"), signed);
  assert.deepEqual(entries.get("signature"), signature);
  assert.deepEqual(
    JSON.parse(String(signed)),
    Object.fromEntries(
      [...source].map(([name, data]) => [name, createHash("sha1").update(data).digest("hex")]),
    ),
  );
});

test("the Wallet signature independently verifies as detached DER against its manifest", async ({
  skip,
  onTestFinished,
}) => {
  try {
    await openssl("openssl", ["version"]);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    skip("OpenSSL is unavailable on this test machine");
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), "papupay-wallet-test-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const keyPath = join(directory, "fixture.key");
  const certPath = join(directory, "fixture.pem");
  const dataPath = join(directory, "manifest.json");
  const sigPath = join(directory, "signature");
  await openssl("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=PapuPay Signing Test",
    "-keyout",
    keyPath,
    "-out",
    certPath,
  ]);
  const certificate = new X509Certificate(await readFile(certPath));
  const key = await readFile(keyPath);
  const files = await passFiles(
    guestBrand({
      id: "cafe-lumi",
      name: "Café Lumi",
      walletLocation: { latitude: 52.1720425, longitude: 21.0185431 },
    }),
    card,
    config,
  );
  const pass = JSON.parse(files.get("pass.json"));
  assert.deepEqual(pass.locations, [
    { latitude: 52.1720425, longitude: 21.0185431, relevantText: "You can collect stamps here." },
  ]);
  assert.match(
    files.get("pl.lproj/pass.strings").toString("utf16le"),
    /Tu możesz zbierać pieczątki/,
  );
  assert.match(
    files.get("ru.lproj/pass.strings").toString("utf16le"),
    /Здесь можно получить отметку/,
  );
  const manifest = Buffer.from(
    JSON.stringify(
      Object.fromEntries(
        [...files].map(([name, bytes]) => [name, createHash("sha1").update(bytes).digest("hex")]),
      ),
    ),
  );
  const signature = await signManifest(
    { openssl: "openssl" } as Parameters<typeof signManifest>[0],
    { certificate, key, wwdr: certificate },
    manifest,
  );
  await Promise.all([writeFile(dataPath, manifest), writeFile(sigPath, signature)]);
  const verified = await openssl(
    "openssl",
    [
      "smime",
      "-verify",
      "-binary",
      "-inform",
      "DER",
      "-in",
      sigPath,
      "-content",
      dataPath,
      "-noverify",
    ],
    { encoding: "buffer" },
  );
  assert.deepEqual(verified.stdout, manifest);
  await writeFile(dataPath, '{"pass.json":"modified"}');
  await assert.rejects(
    openssl("openssl", [
      "smime",
      "-verify",
      "-binary",
      "-inform",
      "DER",
      "-in",
      sigPath,
      "-content",
      dataPath,
      "-noverify",
    ]),
  );
});

test("Sweeto keeps a full-width poster and a seamless dark store card at every balance", async () => {
  const sweeto = {
    id: "sweeto",
    name: "Sweeto",
    logoUrl: "/assets/sweeto/logo-blue.png",
    logoWhiteUrl: "/assets/sweeto/logo-white.png",
  };
  for (let stamps = 0; stamps <= 6; stamps++) {
    const files = await passFiles(sweeto, { ...card, stamps }, config);
    const pass = JSON.parse(files.get("pass.json").toString());
    assert.deepEqual(pass.posterGeneric.headerFields, pass.storeCard.headerFields);
    assert.equal(pass.posterGeneric.headerFields[0].value, "Loyalty card");
    assert.equal(pass.barcodes[0].message, card.checkout);
    for (const scale of [1, 2, 3]) {
      const suffix = scale === 1 ? ".png" : `@${scale}x.png`;
      const strip = await sharp(files.get("strip" + suffix))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const poster = await sharp(files.get("artwork" + suffix))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      assert.equal(strip.info.width, 375 * scale);
      assert.equal(strip.info.height, 144 * scale);
      assert.equal(poster.info.width, 358 * scale);
      assert.equal(poster.info.height, 448 * scale);
      // The whole strip must meet the native logo and loyalty title without a seam.
      assert.equal(pass.backgroundColor, "rgb(18, 60, 45)");
      for (let x = 0; x < strip.info.width; x++) {
        assert.equal(strip.data.readUIntBE(x * 3, 3), 0x123c2d);
      }
      for (const x of [0, poster.info.width - 1]) {
        const colorAt = (y: number) =>
          poster.data.readUIntBE((y * scale * poster.info.width + x) * 3, 3);
        assert.notEqual(colorAt(5), 0x527a63);
        assert.equal(colorAt(160), stamps === 6 ? 0xffd5b0 : 0xfff2d6);
        assert.equal(colorAt(210), 0x527a63);
      }
      // The stamp band curves into the QR background on both layouts.
      for (const [image, bottom, margin, background] of [
        [poster, 199, 14, 0x527a63],
        [strip, 144, 0, 0x123c2d],
      ] as const) {
        const row = (bottom - 2) * scale * image.info.width;
        const edge = (margin + 2) * scale;
        for (const x of [edge, image.info.width - 1 - edge]) {
          assert.equal(image.data.readUIntBE((row + x) * 3, 3), background);
        }
        const center = Math.floor(image.info.width / 2);
        assert.equal(
          image.data.readUIntBE((row + center) * 3, 3),
          stamps === 6 ? 0xffd5b0 : 0xfff2d6,
        );
      }
    }
  }
});

test("Sweeto keeps its illustrated pass: the poster for six stamps, its own strip otherwise", async () => {
  const sweeto = guestBrand({
    id: "sweeto",
    name: "Sweeto",
    logoUrl: "/assets/sweeto/logo-blue.png",
    logoWhiteUrl: "/assets/sweeto/logo-white.png",
  } as VenueSettings);
  assert.equal(passDocument({ ...sweeto, logoUrl: null }, card, config).posterGeneric, undefined);
  const poster = passDocument(sweeto, { ...card, goal: 6 }, config);
  assert.equal(poster.description, "Sweeto · Loyalty card");
  assert.deepEqual(poster.posterGeneric.primaryFields[0], {
    key: "cardCode",
    label: "Card code",
    value: "TESTCARD",
  });
  assert.equal(poster.footerBackgroundColor, "rgb(82, 122, 99)");
  assert.equal(poster.barcodes[0].format, "PKBarcodeFormatQR");
  assert.equal(poster.barcodes[0].message, card.checkout);
  assert.equal(poster.barcodes[0].altText, undefined);
  const files = await passFiles(sweeto, { ...card, goal: 6 }, config);
  assert.match(
    files.get("ar.lproj/pass.strings").toString("utf16le"),
    /"Loyalty card" = "بطاقة الولاء"/,
  );
  for (const name of ["artwork@3x.png", "primaryLogo@2x.png", "strip@2x.png", "logo.png"])
    assert.ok(files.has(name), name);
  assert.deepEqual(
    files.get("artwork@2x.png"),
    await readFile(new URL("./wallet-assets/sweeto-artwork-2@2x.png", import.meta.url)),
  );
  assert.deepEqual(
    files.get("strip@2x.png"),
    await readFile(new URL("./wallet-assets/sweeto-strip-2@2x.png", import.meta.url)),
  );

  // Any other goal: no poster, a drawn Sweeto strip with the right number of stamps.
  const eight = passDocument(sweeto, { ...card, goal: 8 }, config);
  assert.equal(eight.backgroundColor, "rgb(18, 60, 45)");
  assert.equal(eight.posterGeneric, undefined);
  assert.equal(eight.storeCard.secondaryFields[0].value, "Show QR code");
  const drawn = await passFiles(sweeto, { ...card, goal: 8 }, config);
  assert.equal(drawn.has("artwork.png"), false);
  assert.equal((await sharp(drawn.get("strip.png")).metadata()).width, 375);
});
