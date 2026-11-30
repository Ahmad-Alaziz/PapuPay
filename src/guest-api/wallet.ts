import { execFile } from "node:child_process";
import { createHash, createPublicKey, X509Certificate, type KeyObject } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { deflateRawSync } from "node:zlib";
import type { WalletCard } from "./types.ts";
import { createApnsSender, type SigningMaterial } from "./wallet-apns.ts";
import { renderStampSheet, sweetoCheckoutStock, sweetoPassStock } from "./wallet-stamp-sheet.ts";

/** What a pass needs of a venue (a Brand from venues.ts has all of it). */
export type PassBrand = {
  id: string;
  name: string;
  address?: string;
  mapUrl?: string | null;
  photoUrl?: string | null;
  walletLocation?: { latitude: number; longitude: number };
};

/** Per-download details: recovery link, live-update credentials, or the offline TestFlight demo. */
export type PassProfile = {
  offlineDemo?: boolean;
  compactSeed?: boolean;
  serialNumber?: string;
  recoveryUrl?: string;
  webServiceURL?: string;
  authenticationToken?: string;
};

export type PassConfig = { passTypeId: string; teamId: string; origin: string };
type WalletConfig = PassConfig & { p12: Buffer | string; wwdr: Buffer | string; openssl: string; p12Password: string };

type PassField = { key: string; label: string; value: string; attributedValue?: string; changeMessage?: string };
type PassDocument = {
  description: string;
  appLaunchURL: string;
  locations?: { latitude: number; longitude: number; relevantText: string }[];
  storeCard: { headerFields?: PassField[]; primaryFields?: PassField[]; secondaryFields: PassField[]; backFields: PassField[] };
  posterGeneric?: { headerFields?: PassField[]; primaryFields: PassField[]; backFields: PassField[] };
  footerBackgroundColor?: string;
  suppressHeaderDarkening?: boolean;
  [key: string]: unknown;
};

const run = promisify(execFile);

// Pass artwork, read with a plain path. Turbopack rewrites `new URL(…, import.meta.url)`
// and turned the variable file names in it into one fixed file, so every slot got the
// same image. Unbundled (Node scripts, tests) the folder sits next to this module; in
// the deployed app next.config.ts ships it under the project root.
let assetDirectory: string | undefined;
function walletAsset(file: string) {
  assetDirectory ??= [
    import.meta.dirname ? join(import.meta.dirname, "wallet-assets") : null,
    join(process.cwd(), "src", "guest-api", "wallet-assets"),
  ].find((directory): directory is string => Boolean(directory && existsSync(/* turbopackIgnore: true */ directory)))
    ?? join(process.cwd(), "src", "guest-api", "wallet-assets");
  return readFile(/* turbopackIgnore: true */ join(assetDirectory, file));
}
const artworkFiles = ["icon", "logo", "strip"].flatMap((slot) => (
  ["", "@2x", "@3x"].map((scale) => `${slot}${scale}.png`)
));
const demoArtworkFiles = artworkFiles.filter((name) => !name.endsWith("@3x.png"));
const posterFiles = ["artwork", "primaryLogo"].flatMap(slot => ["", "@2x", "@3x"].map(scale => `${slot}${scale}.png`));
const walletPalettes = {
  classic: { paper: "#fff9ee", body: "#102e24", label: "#ff9b66" },
  sweeto: { paper: "#fff6e6", body: sweetoPassStock, label: "#ffd3a4" },
};
const supportUrl = "https://papupay.com/#contact";
// Apple publishes WWDR G4 as the Wallet Pass Type ID issuing CA.
const wwdrG4Fingerprint = "EA:47:57:88:55:38:DD:8C:B5:9F:F4:55:6F:67:60:87:D8:3C:85:E7:09:02:C1:22:E4:2C:08:08:B5:BC:E1:4C";
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes: Buffer) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ -1) >>> 0;
}

// Offline passes need compact ZIP entries so consecutive states share a gzip window.
function zipFiles(files: Map<string, Buffer>, compress: boolean) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path);
    const checksum = crc32(content);
    // Let the enclosing demo gzip find the shared certificate and strip data across states.
    const deflated = compress && !["signature", "pass.json"].includes(path) && !path.startsWith("strip") && !path.startsWith("artwork") && !path.endsWith(".strings")
      ? deflateRawSync(content) : content;
    const compression = deflated.length < content.length ? 8 : 0;
    const packed = compression ? deflated : content;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(compression, 8);
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(packed.length, 18);
    header.writeUInt32LE(content.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, packed);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(compression, 10);
    entry.writeUInt16LE(33, 14);
    entry.writeUInt32LE(checksum, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(content.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += header.length + name.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

export async function buildPassArchive(
  sourceFiles: Iterable<[string, Buffer]>,
  detachedSignature: (manifest: Buffer) => Promise<Buffer>,
  { compress = false }: { compress?: boolean } = {},
) {
  const files = new Map(sourceFiles);
  const hashes = Object.fromEntries([...files].map(([path, data]) => [path, createHash("sha1").update(data).digest("hex")]));
  const manifest = Buffer.from(JSON.stringify(hashes));
  files.set("manifest.json", manifest);
  files.set("signature", await detachedSignature(manifest));
  return zipFiles(files, compress);
}

function rgb(hex: string) {
  return `rgb(${[1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)).join(", ")})`;
}

export function walletSerial(brand: { id: string }, card: { checkout: string }) {
  const serial = createHash("sha256").update(`${brand.id}:${card.checkout}`).digest("hex").slice(0, 32);
  return `${brand.id}-${serial}`;
}

export function publicHttpsOrigin(value: unknown) {
  try {
    const url = new URL(String(value));
    const domain = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash
      || !domain.includes(".") || /\.(?:localhost|local|internal)$/.test(domain) || isIP(domain)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function passLink(url: string, text: string) {
  const href = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const label = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<a href="${href}">${label}</a>`;
}

function passTitle(brand: PassBrand, demo: boolean, translations: Record<string, string> = {}) {
  if (brand.id === "sweeto") {
    const type = demo ? "Demo card" : "Loyalty card";
    return `${brand.name} · ${translations[type] ?? type}`;
  }
  const type = demo ? "Papupay demo card" : "Papupay loyalty card";
  return `${translations[type] ?? type} · ${brand.name}`;
}

export function storePassDocument(brand: PassBrand, card: WalletCard, { passTypeId, teamId, origin }: PassConfig, profile: PassProfile = {}): PassDocument {
  const cardUrl = new URL(`/v/${brand.id}/card`, origin);
  const demo = profile.offlineDemo === true;
  const isSweeto = brand.id === "sweeto";
  const palette = isSweeto ? walletPalettes.sweeto : walletPalettes.classic;
  const liveUpdates = !demo && Boolean(profile.webServiceURL && profile.authenticationToken);
  const remaining = Math.max(0, card.goal - card.stamps);
  const next = remaining
    ? { key: "remaining", label: "Reward in", value: stampCount(remaining) }
    : { key: "reward", label: "Reward", value: "Ready" };
  const cardLink = profile.recoveryUrl ?? cardUrl.href;
  const openCard = {
    key: "website", label: demo ? "TestFlight demo" : "Your loyalty card",
    value: "Open my card", attributedValue: passLink(cardLink, "Open my card"),
  };
  const stampBalance = { key: "stamps", label: "Stamp balance", value: `${card.stamps} / ${card.goal}` };
  const notifyBalance = isSweeto && liveUpdates;
  const compactSeed = demo && profile.compactSeed;
  const usePoster = isSweeto && card.goal === 6 && !compactSeed;
  const firstField = usePoster
    ? { key: "cardCode", label: "Card code", value: card.code }
    : isSweeto
    ? { key: "checkout", label: "At checkout", value: "Show QR code" }
    : { key: "venue", label: "Collect at", value: brand.name };
  const pass: PassDocument = {
    formatVersion: 1,
    passTypeIdentifier: passTypeId,
    teamIdentifier: teamId,
    serialNumber: (demo && profile.serialNumber) || walletSerial(brand, card),
    organizationName: isSweeto ? brand.name : "Papupay",
    description: passTitle(brand, demo),
    ...(isSweeto ? { userInfo: { artworkRevision: 10, stamps: card.stamps } } : {}),
    foregroundColor: rgb(palette.paper),
    backgroundColor: rgb(palette.body),
    labelColor: rgb(palette.label),
    associatedStoreIdentifiers: [6826778125],
    appLaunchURL: cardLink,
    featuredActions: [{ identifier: "open-membership", type: "membershipBenefits", url: cardLink }],
    ...(brand.walletLocation ? {
      locations: [{ ...brand.walletLocation, relevantText: "You can collect stamps here." }],
    } : {}),
    ...(demo || profile.recoveryUrl ? { sharingProhibited: true } : {}),
    ...(liveUpdates ? {
      webServiceURL: profile.webServiceURL, authenticationToken: profile.authenticationToken,
    } : {}),
    barcodes: [{ format: "PKBarcodeFormatQR", message: card.checkout, messageEncoding: "iso-8859-1",
      ...(usePoster ? {} : { altText: card.code }) }],
    storeCard: {
      ...(isSweeto ? { headerFields: [{ key: "kind", label: "", value: demo ? "Demo card" : "Loyalty card" }] } : {}),
      ...(compactSeed ? { primaryFields: [{ ...stampBalance, key: "printedBalance" }] } : {}),
      secondaryFields: [firstField, next],
      backFields: [
        openCard,
        ...(demo ? [{ key: "instructions", label: "About this demo", value: "Test visits and rewards are saved in the app on this device." }] : [
          { key: "instructions", label: "How stamps work", value: "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter." },
        ]),
        ...(brand.address ? [{ key: "address", label: "Visit us", value: brand.address,
          ...(brand.mapUrl ? { attributedValue: passLink(brand.mapUrl, brand.address) } : {}),
        }] : []),
        notifyBalance ? { ...stampBalance, changeMessage: "Stamp balance: %@." } : stampBalance,
        {
          key: "balanceSource",
          label: liveUpdates ? "Live balance" : "Balance when saved",
          value: liveUpdates
            ? "Stamp progress updates automatically in Wallet."
            : demo
              ? "Add this pass again after collecting a stamp or claiming a reward to update it."
              : "Open your browser card for the latest progress or download an updated pass.",
        },
        ...(!demo && profile.recoveryUrl ? [{ key: "venue", label: "Venue page", value: new URL(`/v/${brand.id}`, origin).href }] : []),
        { key: "support", label: "Papupay support", value: supportUrl },
      ],
    },
  };
  if (usePoster) {
    // iOS 27 selects the full-face poster. Earlier Wallet versions use storeCard.
    pass.footerBackgroundColor = rgb(sweetoCheckoutStock);
    pass.suppressHeaderDarkening = true;
    pass.posterGeneric = {
      headerFields: pass.storeCard.headerFields,
      primaryFields: [firstField, next],
      backFields: pass.storeCard.backFields,
    };
  }
  return pass;
}

const translations: Record<string, Record<string, string>> = {
  en: {},
  pl: {
    "Open my card": "Otwórz moją kartę",
    "Your loyalty card": "Twoja karta lojalnościowa",
    "About this demo": "O wersji demonstracyjnej",
    "Test visits and rewards are saved in the app on this device.": "Testowe wizyty i nagrody są zapisywane w aplikacji na tym urządzeniu.",
    "How stamps work": "Jak zbierać pieczątki",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.": "Obsługa dodaje pieczątki przy kasie. Z pełną kartą możesz odebrać nagrodę przy ladzie.",
    "Visit us": "Adres lokalu",
    "Venue page": "Strona lokalu",
    "You can collect stamps here.": "Tu możesz zbierać pieczątki.",
    "Loyalty card": "Karta lojalnościowa",
    "Demo card": "Karta demo",
    "Papupay loyalty card": "Karta lojalnościowa Papupay",
    "Papupay demo card": "Karta demonstracyjna Papupay",
    "TestFlight demo": "Demo TestFlight",
    "Use this card to try the checkout flow.": "Użyj tej karty, aby przetestować obsługę przy kasie.",
    "Collect at": "Zbieraj w",
    "Reward in": "Do nagrody",
    "Reward": "Nagroda",
    "Ready": "Gotowa",
    "Stamp balance": "Liczba pieczątek",
    "Stamp balance: %@.": "Stan pieczątek: %@.",
    "Live balance": "Aktualne pieczątki",
    "Balance when saved": "Stan przy zapisie",
    "Stamp progress updates automatically in Wallet.": "Liczba pieczątek aktualizuje się automatycznie w Portfelu.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.": "Dodaj kartę ponownie po zebraniu pieczątki lub odebraniu nagrody, aby ją zaktualizować.",
    "Open your browser card for the latest progress or download an updated pass.": "Sprawdź aktualną liczbę pieczątek w przeglądarce lub pobierz kartę ponownie.",
    "At checkout": "Przy kasie",
    "Show QR code": "Pokaż kod QR",
    "Show this QR code to collect stamps or redeem your reward.": "Pokaż ten kod QR, aby zebrać pieczątki lub odebrać nagrodę.",
    "Browser card": "Karta w przeglądarce",
    "Restore your card": "Odzyskaj kartę",
    "Open loyalty card": "Otwórz kartę lojalnościową",
    "Card code": "Kod karty",
    "Papupay support": "Pomoc Papupay",
  },
  ru: {
    "Open my card": "Открыть мою карту",
    "Your loyalty card": "Ваша карта лояльности",
    "About this demo": "О демонстрационной версии",
    "Test visits and rewards are saved in the app on this device.": "Пробные посещения и награды сохраняются в приложении на этом устройстве.",
    "How stamps work": "Как получить отметку",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.": "При оплате сотрудник добавит отметку. Когда карта заполнится, заберите награду на кассе.",
    "Visit us": "Адрес заведения",
    "Venue page": "Страница заведения",
    "You can collect stamps here.": "Здесь можно получить отметку.",
    "Loyalty card": "Карта лояльности",
    "Demo card": "Пробная карта",
    "Papupay loyalty card": "Карта лояльности Papupay",
    "Papupay demo card": "Пробная карта Papupay",
    "TestFlight demo": "Демо TestFlight",
    "Use this card to try the checkout flow.": "Используйте эту карту, чтобы проверить обслуживание на кассе.",
    "Collect at": "Где собирать",
    "Reward in": "До награды",
    "Reward": "Награда",
    "Ready": "Готова",
    "Stamp balance": "Количество отметок",
    "Stamp balance: %@.": "Отметки: %@.",
    "Live balance": "Актуальные отметки",
    "Balance when saved": "Отметки при сохранении",
    "Stamp progress updates automatically in Wallet.": "Количество отметок обновляется в Wallet автоматически.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.": "Добавьте карту снова после получения отметки или награды, чтобы обновить её.",
    "Open your browser card for the latest progress or download an updated pass.": "Проверьте актуальные отметки в браузере или скачайте обновлённую карту.",
    "At checkout": "На кассе",
    "Show QR code": "Покажите QR-код",
    "Show this QR code to collect stamps or redeem your reward.": "Покажите этот QR-код, чтобы получить отметки или забрать награду.",
    "Browser card": "Карта в браузере",
    "Restore your card": "Восстановить карту",
    "Open loyalty card": "Открыть карту лояльности",
    "Card code": "Код карты",
    "Papupay support": "Поддержка Papupay",
  },
  uk: {
    "Open my card": "Відкрити мою картку",
    "Your loyalty card": "Ваша картка лояльності",
    "About this demo": "Про демонстрацію",
    "Test visits and rewards are saved in the app on this device.": "Тестові відвідування й винагороди зберігаються в застосунку на цьому пристрої.",
    "How stamps work": "Як збирати штампи",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.": "Під час оплати працівник додасть штамп. Заповніть картку й заберіть винагороду на касі.",
    "Visit us": "Адреса закладу",
    "Venue page": "Сторінка закладу",
    "You can collect stamps here.": "Тут можна отримати штамп.",
    "Loyalty card": "Картка лояльності",
    "Demo card": "Демокартка",
    "Papupay loyalty card": "Картка лояльності Papupay",
    "Papupay demo card": "Демокартка Papupay",
    "TestFlight demo": "Демо TestFlight",
    "Use this card to try the checkout flow.": "Скористайтеся цією карткою, щоб перевірити обслуговування на касі.",
    "Collect at": "Де збирати",
    "Reward in": "До винагороди",
    "Reward": "Винагорода",
    "Ready": "Готова",
    "Stamp balance": "Кількість штампів",
    "Stamp balance: %@.": "Штампи: %@.",
    "Live balance": "Поточна кількість штампів",
    "Balance when saved": "Штампи на час збереження",
    "Stamp progress updates automatically in Wallet.": "Кількість штампів у Wallet оновлюється автоматично.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.": "Додайте картку знову після отримання штампа або винагороди, щоб оновити її.",
    "Open your browser card for the latest progress or download an updated pass.": "Перевірте кількість штампів у браузері або завантажте оновлену картку.",
    "At checkout": "На касі",
    "Show QR code": "Покажіть QR-код",
    "Show this QR code to collect stamps or redeem your reward.": "Покажіть цей QR-код, щоб отримати штамп або забрати винагороду.",
    "Browser card": "Картка в браузері",
    "Restore your card": "Відновити картку",
    "Open loyalty card": "Відкрити картку лояльності",
    "Card code": "Код картки",
    "Papupay support": "Підтримка Papupay",
  },
};

const stampWords: Record<string, Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }> = {
  en: { one: "stamp", other: "stamps" },
  pl: { one: "pieczątka", few: "pieczątki", other: "pieczątek" },
  ru: { one: "отметка", few: "отметки", other: "отметок" },
  uk: { one: "штамп", few: "штампи", other: "штампів" },
};

function stampCount(count: number, language = "en") {
  const words = stampWords[language];
  const form = new Intl.PluralRules(language).select(count);
  return `${count} ${words[form] ?? words.other}`;
}

export async function buildStorePassFiles(brand: PassBrand, card: WalletCard, config: PassConfig, profile: PassProfile = {}) {
  const pass = storePassDocument(brand, card, config, profile);
  const isSweeto = brand.id === "sweeto";
  // Only the protected CI seed needs to travel through an encrypted secret.
  // Installed demo passes and downloaded passes get the same Retina artwork.
  const compactSeed = profile.offlineDemo && profile.compactSeed;
  let filenames = artworkFiles;
  if (compactSeed) filenames = demoArtworkFiles.filter(name => !name.startsWith("strip"));
  else if (pass.posterGeneric) filenames = [...artworkFiles, ...posterFiles];
  const images = await Promise.all(filenames.map(async (name): Promise<[string, Buffer]> => {
    if (pass.posterGeneric && (name.startsWith("artwork") || name.startsWith("strip"))) {
      const stamps = Math.max(0, Math.min(6, Math.trunc(card.stamps)));
      const variant = stamps ? name.replace(/^(artwork|strip)/, `$1-${stamps}`) : name;
      return [name, await walletAsset(`sweeto-${variant}`)];
    }
    if (name.startsWith("strip")) {
      const scale = Number(name.match(/@(\d)x/)?.[1] ?? 1);
      return [name, renderStampSheet(card, scale, isSweeto ? "sweeto" : "classic")];
    }
    const file = isSweeto ? `sweeto-${name}` : name;
    return [name, await walletAsset(file)];
  }));
  const files = new Map<string, Buffer>([["pass.json", Buffer.from(JSON.stringify(pass))], ...images]);
  const remaining = Math.max(0, card.goal - card.stamps);
  const fields = [...(pass.storeCard.headerFields ?? []), ...(pass.storeCard.primaryFields ?? []), ...pass.storeCard.secondaryFields, ...pass.storeCard.backFields];
  for (const [language, values] of Object.entries(translations)) {
    const localized: Record<string, string> = { [pass.description]: passTitle(brand, profile.offlineDemo === true, values) };
    for (const { relevantText } of pass.locations ?? []) localized[relevantText] = values[relevantText] ?? relevantText;
    for (const { label, value, changeMessage } of fields) {
      if (changeMessage && Object.hasOwn(values, changeMessage)) localized[changeMessage] = values[changeMessage];
      if (Object.hasOwn(values, label)) localized[label] = values[label];
      if (Object.hasOwn(values, value)) localized[value] = values[value];
    }
    if (remaining > 0) localized[stampCount(remaining)] = stampCount(remaining, language);
    const cardAction = pass.storeCard.backFields[0];
    localized[cardAction.attributedValue!] = passLink(pass.appLaunchURL, values[cardAction.value] ?? cardAction.value);
    const strings = Object.entries(localized)
      .map(([key, value]) => `${JSON.stringify(key)} = ${JSON.stringify(value)};`)
      .join("\n");
    files.set(`${language}.lproj/pass.strings`, Buffer.from("\uFEFF" + strings + "\n", "utf16le"));
  }
  return files;
}

async function withTempFolder<T>(work: (folder: string) => Promise<T>) {
  const temp = await mkdtemp(join(tmpdir(), "papupay-wallet-"));
  try { return await work(temp); }
  finally { await rm(temp, { recursive: true, force: true }); }
}

function current(certificate: X509Certificate) {
  const now = Date.now();
  return now >= Date.parse(certificate.validFrom) && now <= Date.parse(certificate.validTo);
}

function walletConfiguration(env: Record<string, string | undefined>): WalletConfig | null {
  const passTypeId = env.PAPUPAY_WALLET_PASS_TYPE_ID;
  const teamId = env.PAPUPAY_WALLET_TEAM_ID;
  const p12 = signingSource(env.PAPUPAY_WALLET_P12_BASE64, env.PAPUPAY_WALLET_P12_PATH);
  const wwdr = signingSource(env.PAPUPAY_WALLET_WWDR_BASE64, env.PAPUPAY_WALLET_WWDR_PATH);
  if (!/^pass\.[a-z0-9]+(?:[.-][a-z0-9]+)+$/i.test(passTypeId ?? "") || !/^[A-Z0-9]{10}$/.test(teamId ?? "") || !p12 || !wwdr) return null;

  try {
    const url = new URL(env.PAPUPAY_WALLET_ORIGIN || "https://papupay.com");
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return {
      passTypeId: passTypeId!, teamId: teamId!, p12, wwdr, origin: url.origin,
      openssl: env.PAPUPAY_WALLET_OPENSSL || "openssl",
      p12Password: env.PAPUPAY_WALLET_P12_PASSWORD ?? "",
    };
  } catch {
    return null;
  }
}

function signingSource(encoded: string | undefined, file: string | undefined) {
  if (!encoded) return file;
  const data = encoded.replace(/\s/g, "");
  if (!data || data.length > 65_536) return null;
  const bytes = Buffer.from(data, "base64");
  return bytes.toString("base64") === data ? bytes : null;
}

function openssl(config: WalletConfig, args: string[], password?: string) {
  return run(config.openssl, args, {
    // Only what OpenSSL needs: no secrets from the server's environment.
    env: { PATH: process.env.PATH, ...(password === undefined ? {} : { PAPUPAY_PKPASS_PASSWORD: password }) } as unknown as NodeJS.ProcessEnv,
    timeout: 10_000,
    maxBuffer: 65_536,
    windowsHide: true,
  });
}

async function loadSigningMaterial(config: WalletConfig): Promise<SigningMaterial | null> {
  return withTempFolder(async (temp) => {
    const certificatePath = join(temp, "signer.pem");
    const keyPath = join(temp, "key.pem");
    const p12Path: string = Buffer.isBuffer(config.p12) ? join(temp, "signer.p12") : config.p12;
    if (Buffer.isBuffer(config.p12)) await writeFile(p12Path, config.p12, { mode: 0o600 });
    const extract = async (flags: string[]) => {
      const common = ["pkcs12", ...flags, "-in", p12Path, "-passin", "env:PAPUPAY_PKPASS_PASSWORD"];
      const results = await Promise.allSettled([
        openssl(config, [...common, "-clcerts", "-nokeys", "-out", certificatePath], config.p12Password),
        openssl(config, [...common, "-nocerts", "-nodes", "-out", keyPath], config.p12Password),
      ]);
      if (results.some(({ status }) => status === "rejected")) throw new Error("Pass credential extraction failed");
    };
    try { await extract([]); }
    catch { await extract(["-legacy"]); }

    const [pem, key, wwdrFile] = await Promise.all([
      readFile(/* turbopackIgnore: true */ certificatePath), readFile(/* turbopackIgnore: true */ keyPath),
      Buffer.isBuffer(config.wwdr) ? config.wwdr : readFile(/* turbopackIgnore: true */ config.wwdr),
    ]);
    const certificate = new X509Certificate(pem);
    const wwdr = new X509Certificate(wwdrFile);
    const subject = certificate.subject.split("\n");
    const hasPassType = ["UID", "userId", "0.9.2342.19200300.100.1.1"].some((name) => subject.includes(`${name}=${config.passTypeId}`));
    const hasTeam = subject.includes(`OU=${config.teamId}`);
    const chainLooksCorrect = wwdr.ca && wwdr.fingerprint256 === wwdrG4Fingerprint && certificate.checkIssued(wwdr);
    const publicKey = (value: KeyObject) => value.export({ type: "spki", format: "der" });
    if (!hasPassType || !hasTeam || !chainLooksCorrect || !certificate.verify(wwdr.publicKey)
      || !publicKey(certificate.publicKey).equals(publicKey(createPublicKey(key)))) return null;
    return { certificate, key, wwdr };
  });
}

export async function signManifest(config: WalletConfig, material: SigningMaterial, manifest: Buffer) {
  return withTempFolder(async (temp) => {
    const files = {
      manifest: join(temp, "manifest.json"), signer: join(temp, "signer.pem"),
      key: join(temp, "key.pem"), wwdr: join(temp, "wwdr.pem"), signature: join(temp, "signature"),
    };
    await Promise.all([
      writeFile(files.manifest, manifest, { mode: 0o600 }),
      writeFile(files.signer, material.certificate.toString(), { mode: 0o600 }),
      writeFile(files.key, material.key, { mode: 0o600 }),
      writeFile(files.wwdr, material.wwdr.toString(), { mode: 0o600 }),
    ]);
    await openssl(config, ["smime", "-sign", "-binary", "-in", files.manifest, "-signer", files.signer,
      "-inkey", files.key, "-certfile", files.wwdr, "-outform", "DER", "-out", files.signature]);
    return readFile(/* turbopackIgnore: true */ files.signature);
  });
}

export function createWalletSigner(env: Record<string, string | undefined>) {
  const config = walletConfiguration(env);
  const updateOrigin = config ? publicHttpsOrigin(env.PAPUPAY_WALLET_WEBSERVICE_ORIGIN) : null;
  let signingMaterial: Promise<SigningMaterial | null> | undefined;
  async function material() {
    if (!config) return null;
    signingMaterial ??= loadSigningMaterial(config).catch(() => null);
    const signer = await signingMaterial;
    return signer && current(signer.certificate) && current(signer.wwdr) ? signer : null;
  }
  const push = createApnsSender(material);
  return {
    passTypeId: config?.passTypeId,
    updateOrigin,
    deliver: push.send,
    close: push.close,
    async available() { return Boolean(await material()); },
    async issue(brand: PassBrand, card: WalletCard, profile?: PassProfile) {
      const signer = await material();
      if (!signer) return null;
      const files = await buildStorePassFiles(brand, card, config!, profile);
      return buildPassArchive(files, (manifest) => signManifest(config!, signer, manifest), { compress: profile?.offlineDemo === true });
    },
  };
}
