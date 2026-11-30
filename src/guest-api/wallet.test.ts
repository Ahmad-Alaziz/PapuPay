import assert from "node:assert/strict";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { promisify } from "node:util";
import { crc32, gzipSync } from "node:zlib";
import { buildPassArchive, buildStorePassFiles, signManifest, storePassDocument } from "./wallet.ts";
import { guestBrand } from "./venues.ts";
import type { VenueSettings } from "./types.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- the assertions read pass JSON and the file map freely */
type Loose = any;
// The builders, typed loosely for reading their output in assertions.
const passDocument = storePassDocument as (...args: Parameters<typeof storePassDocument>) => Loose;
const passFiles = buildStorePassFiles as (...args: Parameters<typeof buildStorePassFiles>) => Promise<Map<string, Loose>>;


const openssl = promisify(execFile);
const brand = { id: "berry-counter", name: "Berry Counter", theme: { ink: "#64344e", background: "#fff8fb", accent: "#98546d" } };
const card = { checkout: "pp_fixture_checkout_identifier", code: "TESTCARD", stamps: 2, goal: 6 };
const config = { passTypeId: "pass.test.papupay", teamId: "TESTTEAM01", origin: "https://example.test" };

test("only a venue's own valid storefront pin is attached to its pass", () => {
  const sweeto = { id: "sweeto", name: "Sweeto" };
  const sweetoPin = { latitude: 52.1720425, longitude: 21.0185431 };
  const otherPin = { latitude: 0, longitude: -1.2 };
  const locations = (entry?: Record<string, unknown>) => {
    const brand = guestBrand((entry ?? { id: "sweeto", name: "Sweeto" }) as VenueSettings);
    return passDocument(brand, card, config).locations;
  };
  assert.deepEqual(locations(), [{ ...sweetoPin, relevantText: "You can collect stamps here." }]);
  assert.deepEqual(locations(sweeto), locations());
  assert.equal(locations(brand), undefined);
  assert.equal(locations({ ...sweeto, address: "New address" }), undefined);
  assert.equal(locations({ ...sweeto, mapUrl: "https://example.test/new" }), undefined);
  for (const walletLocation of [null, {}, { latitude: "0", longitude: 10 },
    { latitude: NaN, longitude: 1 }, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: -181 }]) {
    assert.equal(locations({ ...sweeto, walletLocation }), undefined);
  }
  for (const venue of [sweeto, brand]) {
    assert.deepEqual(locations({ ...venue, address: "New address", walletLocation: otherPin }),
      [{ ...otherPin, relevantText: "You can collect stamps here." }]);
  }
});

test("the Papupay Wallet pass shows progress and venue identity with the original checkout code", () => {
  const pass = passDocument(brand, card, config);
  assert.equal(pass.organizationName, "Papupay");
  assert.equal(Object.hasOwn(pass, "logoText"), false);
  assert.equal(pass.description, "Papupay loyalty card · Berry Counter");
  assert.equal(pass.backgroundColor, "rgb(16, 46, 36)");
  assert.equal(pass.storeCard.primaryFields, undefined);
  assert.deepEqual(pass.storeCard.secondaryFields, [
    { key: "venue", label: "Collect at", value: brand.name },
    { key: "remaining", label: "Reward in", value: "4 stamps" },
  ]);
  assert.deepEqual(pass.barcodes[0], {
    format: "PKBarcodeFormatQR", message: card.checkout, messageEncoding: "iso-8859-1", altText: card.code,
  });
  assert.deepEqual(pass.featuredActions, [{ identifier: "open-membership", type: "membershipBenefits", url: "https://example.test/v/berry-counter/card" }]);
  assert.deepEqual(pass.associatedStoreIdentifiers, [6826778125]);
  assert.equal(pass.appLaunchURL, pass.featuredActions[0].url);
  assert.equal(pass.storeCard.backFields[0].attributedValue, '<a href="https://example.test/v/berry-counter/card">Open my card</a>');
  assert.equal(pass.storeCard.backFields.find(({ key }: Loose) => key === "balanceSource").label, "Balance when saved");
  assert.equal(pass.serialNumber, passDocument(brand, { ...card, stamps: 3 }, config).serialNumber);
  assert.notEqual(pass.serialNumber, passDocument({ ...brand, id: "forest-counter" }, card, config).serialNumber);
  assert.equal(pass.sharingProhibited, undefined);
  const recovery = passDocument(brand, card, config, { recoveryUrl: "https://example.test/v/berry-counter/restore#token=fixture" });
  assert.equal(recovery.sharingProhibited, true);
  assert.match(recovery.storeCard.backFields[0].attributedValue, /#token=fixture/);
  const live = passDocument(brand, card, config, {
    webServiceURL: "https://example.test/api/v/berry-counter/wallet", authenticationToken: "fixture",
  });
  assert.equal(live.authenticationToken, "fixture");
  assert.equal(live.storeCard.backFields.find(({ key }: Loose) => key === "balanceSource").label, "Live balance");
  assert.equal(live.serialNumber, pass.serialNumber);
  assert.equal(passDocument(brand, { ...card, stamps: 0, goal: 9 }, config).storeCard.secondaryFields[1].value, "9 stamps");
  assert.equal(passDocument(brand, { ...card, stamps: 8, goal: 9 }, config).storeCard.secondaryFields[1].value, "1 stamp");
  assert.deepEqual(passDocument(brand, { ...card, stamps: 9, goal: 9 }, config).storeCard.secondaryFields[1],
    { key: "reward", label: "Reward", value: "Ready" });
});

test("Wallet bundles native-size artwork and localized terms and recovery links", async () => {
  const recoveryUrl = "https://example.test/v/berry-counter/restore#token=fixture";
  const files = await passFiles(brand, card, config, { recoveryUrl });
  for (const [image, width, height] of [["icon", 38, 38], ["logo", 160, 50], ["strip", 375, 144]] as const) {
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
  assert.match(polish, /Karta lojalnościowa Papupay · Berry Counter/);
  assert.ok(polish.includes(JSON.stringify(`<a href="${recoveryUrl}">Otwórz moją kartę</a>`)));
  assert.ok(files.get("en.lproj/pass.strings"));
  assert.match(files.get("ru.lproj/pass.strings").toString("utf16le"), /"Reward in" = "До награды"/);
  const ukrainian = files.get("uk.lproj/pass.strings").toString("utf16le");
  assert.match(ukrainian, /"4 stamps" = "4 штампи"/);
  assert.match(ukrainian, /"Reward in" = "До винагороди"/);
});

test("only updatable Sweeto passes announce their actual stamp balance", async () => {
  const sweeto = { id: "sweeto", name: "Sweeto" };
  const live = { webServiceURL: "https://example.test/", authenticationToken: "fixture" };
  for (const stamps of [0, 1, 6]) {
    const pass = passDocument(sweeto, { ...card, goal: 6, stamps }, config, live);
    assert.deepEqual(pass.storeCard.backFields.find((field: Loose) => field.key === "stamps"), {
      key: "stamps", label: "Stamp balance", value: `${stamps} / 6`, changeMessage: "Stamp balance: %@.",
    });
    assert.equal(pass.storeCard.headerFields[0].value, "Loyalty card");
  }
  const files = await passFiles(sweeto, card, config, live);
  for (const [lang, message] of [["pl", "Stan pieczątek: %@."], ["ru", "Отметки: %@."]]) {
    assert.ok(files.get(`${lang}.lproj/pass.strings`).toString("utf16le").includes(`"Stamp balance: %@." = "${message}"`));
  }
  for (const pass of [passDocument(sweeto, card, config),
    passDocument(sweeto, card, config, { ...live, offlineDemo: true }), passDocument(brand, card, config, live)]) {
    if (pass.description.includes("Sweeto")) assert.equal(pass.storeCard.backFields.find((f: Loose) => f.key === "stamps").value, "2 / 6");
    else assert.equal(pass.storeCard.headerFields, undefined);
    assert.ok(!JSON.stringify(pass).includes("changeMessage"));
  }
});

test("offline demo passes keep their identity and fit the TestFlight bundle", async () => {
  const sweeto = { id: "sweeto", name: "Sweeto" };
  const compactSeeds = [];
  const strips = new Set();
  const posters = new Set();
  const certificateFixture = createHash("shake256", { outputLength: 3000 }).update("shared certificate chain").digest();
  const [sweetoLogo, sweetoIcon] = await Promise.all(["logo", "icon"].map((name) =>
    readFile(new URL(`./wallet-assets/sweeto-${name}@2x.png`, import.meta.url))));
  for (let stamps = 0; stamps <= 6; stamps += 1) {
    const files = await passFiles(sweeto, { ...card, stamps }, config, {
      offlineDemo: true, serialNumber: "fixture-demo", recoveryUrl: `https://papupay.com/v/sweeto/restore#demo=sweeto-testflight-v1.${stamps}`, webServiceURL: "https://example.test/", authenticationToken: "fixture",
    });
    const demo = JSON.parse(files.get("pass.json"));
    assert.equal(demo.organizationName, "Sweeto");
    assert.equal(demo.description, "Sweeto · Demo card");
    assert.deepEqual(demo.posterGeneric.headerFields, demo.storeCard.headerFields);
    assert.deepEqual(demo.posterGeneric.backFields, demo.storeCard.backFields);
    assert.deepEqual(demo.posterGeneric.primaryFields, demo.storeCard.secondaryFields);
    assert.ok(files.has("primaryLogo.png"));
    const artwork = files.get("artwork.png");
    assert.deepEqual([artwork.readUInt32BE(16), artwork.readUInt32BE(20)], [358, 448]);
    posters.add(createHash("sha256").update(artwork).digest("hex"));
    const posterPixel = (top: number) => sharp(artwork).extract({ left: 179, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    assert.deepEqual(await posterPixel(10), Buffer.from([18, 60, 45]));
    assert.deepEqual(await posterPixel(400), Buffer.from([82, 122, 99]));
    assert.equal(demo.footerBackgroundColor, `rgb(${[...await posterPixel(400)].join(", ")})`);
    assert.equal(demo.backgroundColor, "rgb(18, 60, 45)");
    assert.equal(demo.labelColor, "rgb(255, 211, 164)");
    assert.deepEqual(demo.storeCard.secondaryFields[0], { key: "cardCode", label: "Card code", value: card.code });
    assert.equal(demo.storeCard.backFields.at(-1).label, "Papupay support");
    assert.equal(demo.serialNumber, "fixture-demo");
    assert.equal(demo.barcodes[0].message, card.checkout);
    assert.equal(demo.storeCard.headerFields[0].value, "Demo card");
    assert.equal(demo.storeCard.backFields.find((f: Loose) => f.key === "stamps").value, `${stamps} / 6`);
    assert.equal(demo.storeCard.backFields[0].label, "TestFlight demo");
    assert.equal(demo.appLaunchURL, `https://papupay.com/v/sweeto/restore#demo=sweeto-testflight-v1.${stamps}`);
    assert.equal(demo.featuredActions[0].url, demo.appLaunchURL);
    assert.equal(demo.storeCard.backFields[0].attributedValue, `<a href="${demo.appLaunchURL}">Open my card</a>`);
    assert.equal(demo.storeCard.secondaryFields[1].key, stamps < 6 ? "remaining" : "reward");
    assert.equal(demo.webServiceURL, undefined);
    assert.equal(demo.authenticationToken, undefined);
    assert.equal(demo.sharingProhibited, true);
    assert.equal(Object.hasOwn(demo, "logoText"), false);
    const polish = files.get("pl.lproj/pass.strings").toString("utf16le");
    assert.match(polish, /"Sweeto · Demo card" = "Sweeto · Karta demo"/);
    assert.match(polish, /"Card code" = "Kod karty"/);
    const logo = files.get("logo@2x.png");
    assert.deepEqual(logo, sweetoLogo);
    assert.deepEqual(files.get("icon@2x.png"), sweetoIcon);
    assert.equal(logo.readUInt32BE(16), 320);
    assert.equal(logo.readUInt32BE(20), 100);
    const guestStrip = await readFile(new URL(`../../public/assets/sweeto/pass-strips/${stamps}.png`, import.meta.url));
    const live = await passFiles(sweeto, { ...card, stamps }, config);
    for (const slot of ["primaryLogo", "artwork", "strip"]) {
      for (const suffix of ["", "@2x", "@3x"]) {
        const file = `${slot}${suffix}.png`;
        assert.ok(files.has(file));
        assert.deepEqual(files.get(file), live.get(file));
      }
    }
    const retina = files.get("artwork@3x.png");
    assert.deepEqual([retina.readUInt32BE(16), retina.readUInt32BE(20)], [1074, 1344]);
    const strip = live.get("strip@2x.png");
    const stampBand = { left: 32, width: 686, height: 122 };
    const guestPixels = await sharp(guestStrip).extract({ ...stampBand, top: 0 }).removeAlpha().raw().toBuffer();
    const walletPixels = await sharp(strip).extract({ ...stampBand, top: 144 }).removeAlpha().raw().toBuffer();
    assert.deepEqual(guestPixels, walletPixels);
    // Wallet's bottom corners reveal its own green. The in-app card clips its row itself.
    for (const left of [0, 749]) {
      const corner = { left, width: 1, height: 1 };
      assert.deepEqual(await sharp(strip).extract({ ...corner, top: 287 }).removeAlpha().raw().toBuffer(), Buffer.from([18, 60, 45]));
      assert.deepEqual(await sharp(guestStrip).extract({ ...corner, top: 143 }).removeAlpha().raw().toBuffer(), Buffer.from([255, 211, 164]));
    }
    const balanceGreen = await sharp(strip).extract({ left: 300, top: 10, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    assert.equal(demo.backgroundColor, `rgb(${[...balanceGreen].join(", ")})`);
    strips.add(createHash("sha256").update(strip).digest("hex"));
    const archive = await buildPassArchive(files, async (manifest) => Buffer.concat([
      certificateFixture, createHash("sha256").update(manifest).digest(),
    ]), { compress: true });
    assert.ok(archive.length <= 224 * 1024);
    const seed = await passFiles(sweeto, { ...card, stamps }, config, { offlineDemo: true, compactSeed: true, serialNumber: "fixture-demo" });
    const seedDocument = JSON.parse(seed.get("pass.json"));
    assert.deepEqual(seedDocument.barcodes, [{ ...demo.barcodes[0], altText: card.code }]);
    assert.equal(seedDocument.serialNumber, demo.serialNumber);
    assert.equal(seedDocument.storeCard.primaryFields[0].value, `${stamps} / 6`);
    const seedArchive = await buildPassArchive(seed, async () => certificateFixture, { compress: true });
    assert.ok(seedArchive.length <= 50 * 1024);
    compactSeeds.push(seedArchive);
  }
  assert.equal(strips.size, 7);
  assert.equal(posters.size, 7);
  assert.ok(gzipSync(Buffer.concat(compactSeeds)).toString("base64").length < 48 * 1024);
});

test("ZIP package hashes exactly the source files and passes the same manifest to the signer", async () => {
  const pass = Buffer.from('{"formatVersion":1}');
  const icon = Buffer.from("fake-icon-for-archive-test");
  const source = new Map([["pass.json", pass], ["icon.png", icon]]);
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
  assert.deepEqual(JSON.parse(String(signed)), Object.fromEntries([...source].map(([name, data]) => [name, createHash("sha1").update(data).digest("hex")])));
});

test("the Wallet signature independently verifies as detached DER against its manifest", async ({ skip, onTestFinished }) => {
  try { await openssl("openssl", ["version"]); }
  catch (error) {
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
  await openssl("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj",
    "/CN=PapuPay Signing Test", "-keyout", keyPath, "-out", certPath]);
  const certificate = new X509Certificate(await readFile(certPath));
  const key = await readFile(keyPath);
  const files = await passFiles(guestBrand({ id: "sweeto", name: "Sweeto" }), card, config);
  const pass = JSON.parse(files.get("pass.json"));
  assert.deepEqual(pass.locations, [{ latitude: 52.1720425, longitude: 21.0185431, relevantText: "You can collect stamps here." }]);
  assert.match(files.get("pl.lproj/pass.strings").toString("utf16le"), /Tu możesz zbierać pieczątki/);
  assert.match(files.get("ru.lproj/pass.strings").toString("utf16le"), /Здесь можно получить отметку/);
  const manifest = Buffer.from(JSON.stringify(Object.fromEntries(
    [...files].map(([name, bytes]) => [name, createHash("sha1").update(bytes).digest("hex")])
  )));
  const signature = await signManifest({ openssl: "openssl" } as Parameters<typeof signManifest>[0], { certificate, key, wwdr: certificate }, manifest);
  await Promise.all([writeFile(dataPath, manifest), writeFile(sigPath, signature)]);
  const verified = await openssl("openssl", ["smime", "-verify", "-binary", "-inform", "DER", "-in", sigPath,
    "-content", dataPath, "-noverify"], { encoding: "buffer" });
  assert.deepEqual(verified.stdout, manifest);
  await writeFile(dataPath, '{"pass.json":"modified"}');
  await assert.rejects(openssl("openssl", ["smime", "-verify", "-binary", "-inform", "DER", "-in", sigPath,
    "-content", dataPath, "-noverify"]));
});
