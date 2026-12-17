import { execFile } from "node:child_process";
import { createHash, createPublicKey, X509Certificate, type KeyObject } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { WalletCard } from "./types.ts";
import { createApnsSender, type SigningMaterial } from "./wallet-apns.ts";
import { renderStampSheet, sweetoInks } from "./wallet-stamp-sheet.ts";
import {
  createLogoLoader,
  css,
  passColors,
  renderLogoArtwork,
  stripInks,
  type VenueTheme,
} from "./wallet-branding.ts";

/** What a pass needs of a venue (a Brand from venues.ts has all of it). */
export interface PassBrand {
  id: string;
  name: string;
  address?: string;
  mapUrl?: string | null;
  photoUrl?: string | null;
  logoUrl?: string | null;
  logoWhiteUrl?: string | null;
  theme?: VenueTheme;
  walletLocation?: { latitude: number; longitude: number };
}

/** Per-download details: recovery link and live-update credentials. */
export interface PassProfile {
  recoveryUrl?: string;
  webServiceURL?: string;
  authenticationToken?: string;
}

export interface PassConfig {
  passTypeId: string;
  teamId: string;
  origin: string;
}
interface WalletConfig extends PassConfig {
  p12: Buffer | string;
  wwdr: Buffer | string;
  openssl: string;
  p12Password: string;
}

interface PassField {
  key: string;
  label: string;
  value: string;
  attributedValue?: string;
  changeMessage?: string;
}
interface PassDocument {
  description: string;
  appLaunchURL: string;
  locations?: { latitude: number; longitude: number; relevantText: string }[];
  storeCard: {
    headerFields?: PassField[];
    primaryFields?: PassField[];
    secondaryFields: PassField[];
    backFields: PassField[];
  };
  [key: string]: unknown;
}

const run = promisify(execFile);

// Pass artwork, read with a plain path. Turbopack rewrites `new URL(…, import.meta.url)`
// and turned the variable file names in it into one fixed file, so every slot got the
// same image. Unbundled (Node scripts, tests) the folder sits next to this module; in
// the deployed app next.config.ts ships it under the project root.
let assetDirectory: string | undefined;
const walletAsset = (file: string) => {
  assetDirectory ??=
    [
      import.meta.dirname
        ? join(/* turbopackIgnore: true */ import.meta.dirname, "wallet-assets")
        : null,
      join(process.cwd(), "src", "guest-api", "wallet-assets"),
    ].find((directory): directory is string =>
      Boolean(directory && existsSync(/* turbopackIgnore: true */ directory)),
    ) ?? join(process.cwd(), "src", "guest-api", "wallet-assets");
  return readFile(join(/* turbopackIgnore: true */ assetDirectory, file));
};
const artworkFiles = ["icon", "logo", "strip"].flatMap((slot) =>
  ["", "@2x", "@3x"].map((scale) => `${slot}${scale}.png`),
);
// One pass template for every venue, filled with the venue's name, colours and logo.
// Sweeto keeps its own illustrated pass: Sweeto's palette and stamp strip, and on
// iOS 27 a full-face poster drawn for its six-stamp card (wallet-assets/sweeto-*).
const posterFiles = ["artwork", "primaryLogo"].flatMap((slot) =>
  ["", "@2x", "@3x"].map((scale) => `${slot}${scale}.png`),
);
const sweetoPalette = { foreground: "#fff6e6", body: "#123c2d", label: "#ffd3a4" };
const sweetoCheckoutStock = "#527a63";
const sweetoPosterGoal = 6;
// This illustration includes the original logo and colours. Never reinsert
// it when the merchant has removed a logo or replaced their visual identity.
const isSweetoPass = (brand: PassBrand) =>
  brand.id === "sweeto" &&
  brand.logoUrl === "/assets/sweeto/logo-blue.png" &&
  brand.logoWhiteUrl === "/assets/sweeto/logo-white.png" &&
  (!brand.theme || (brand.theme.ink === "#123c2d" && brand.theme.accent === "#ff7938"));
/** "#rrggbb" as the rgb() Wallet expects. */
const rgb = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16}, ${(value >> 8) & 255}, ${value & 255})`;
};
const supportUrl = "https://papupay.com/#contact";
// Apple publishes WWDR G4 as the Wallet Pass Type ID issuing CA.
const wwdrG4Fingerprint =
  "EA:47:57:88:55:38:DD:8C:B5:9F:F4:55:6F:67:60:87:D8:3C:85:E7:09:02:C1:22:E4:2C:08:08:B5:BC:E1:4C";
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

const crc32 = (bytes: Buffer) => {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ -1) >>> 0;
};

// Entries are stored uncompressed: pass files are small and mostly PNG already.
const zipFiles = (files: Map<string, Buffer>) => {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path);
    const checksum = crc32(content);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8); // stored, no compression
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(content.length, 18);
    header.writeUInt32LE(content.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, content);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(0, 10);
    entry.writeUInt16LE(33, 14);
    entry.writeUInt32LE(checksum, 16);
    entry.writeUInt32LE(content.length, 20);
    entry.writeUInt32LE(content.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += header.length + name.length + content.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
};

export const buildPassArchive = async (
  sourceFiles: Iterable<[string, Buffer]>,
  detachedSignature: (manifest: Buffer) => Promise<Buffer>,
) => {
  const files = new Map(sourceFiles);
  const hashes = Object.fromEntries(
    [...files].map(([path, data]) => [path, createHash("sha1").update(data).digest("hex")]),
  );
  const manifest = Buffer.from(JSON.stringify(hashes));
  files.set("manifest.json", manifest);
  files.set("signature", await detachedSignature(manifest));
  return zipFiles(files);
};

export const walletSerial = (brand: Pick<PassBrand, "id">, card: Pick<WalletCard, "checkout">) => {
  const serial = createHash("sha256")
    .update(`${brand.id}:${card.checkout}`)
    .digest("hex")
    .slice(0, 32);
  return `${brand.id}-${serial}`;
};

export const publicHttpsOrigin = (value: unknown) => {
  try {
    const url = new URL(String(value));
    const domain = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      !domain.includes(".") ||
      /\.(?:localhost|local|internal)$/.test(domain) ||
      isIP(domain)
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
};

const passLink = (url: string, text: string) => {
  const href = url
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const label = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<a href="${href}">${label}</a>`;
};

const passTitle = (brand: PassBrand, translations: Record<string, string> = {}) => {
  const type = "Loyalty card";
  return isSweetoPass(brand)
    ? `${brand.name} · ${translations[type] ?? type}`
    : `${translations[type] ?? type} · ${brand.name}`;
};

export interface StorePassDocumentOptions {
  hasLogo?: boolean;
}

export const storePassDocument = (
  brand: PassBrand,
  card: WalletCard,
  { passTypeId, teamId, origin }: PassConfig,
  profile: PassProfile = {},
  { hasLogo = false }: StorePassDocumentOptions = {},
): PassDocument => {
  const colors = passColors(brand.theme);
  const cardUrl = new URL(`/v/${brand.id}/card`, origin);
  const liveUpdates = Boolean(profile.webServiceURL && profile.authenticationToken);
  const remaining = Math.max(0, card.goal - card.stamps);
  const next = remaining
    ? { key: "remaining", label: "Reward in", value: stampCount(remaining) }
    : { key: "reward", label: "Reward", value: "Ready" };
  const cardLink = profile.recoveryUrl ?? cardUrl.href;
  const openCard = {
    key: "website",
    label: "Your loyalty card",
    value: "Open my card",
    attributedValue: passLink(cardLink, "Open my card"),
  };
  const stampBalance = {
    key: "stamps",
    label: "Stamp balance",
    value: `${card.stamps} / ${card.goal}`,
  };
  const isSweeto = isSweetoPass(brand);
  const usePoster = isSweeto && card.goal === sweetoPosterGoal;
  const firstField = usePoster
    ? { key: "cardCode", label: "Card code", value: card.code }
    : isSweeto
      ? { key: "checkout", label: "At checkout", value: "Show QR code" }
      : { key: "venue", label: "Collect at", value: brand.name };
  const pass: PassDocument = {
    formatVersion: 1,
    passTypeIdentifier: passTypeId,
    teamIdentifier: teamId,
    serialNumber: walletSerial(brand, card),
    // The venue is the issuer guests see; PapuPay stays on the back as support.
    organizationName: brand.name,
    description: passTitle(brand),
    ...(isSweeto ? { userInfo: { artworkRevision: 11, stamps: card.stamps } } : {}),
    // With a logo the venue's name is already on the card; without one, it's the header text.
    ...(hasLogo || isSweeto ? {} : { logoText: brand.name }),
    foregroundColor: isSweeto ? rgb(sweetoPalette.foreground) : css(colors.foreground),
    backgroundColor: isSweeto ? rgb(sweetoPalette.body) : css(colors.body),
    labelColor: isSweeto ? rgb(sweetoPalette.label) : css(colors.label),
    associatedStoreIdentifiers: [6826778125],
    appLaunchURL: cardLink,
    featuredActions: [{ identifier: "open-membership", type: "membershipBenefits", url: cardLink }],
    ...(brand.walletLocation
      ? {
          locations: [{ ...brand.walletLocation, relevantText: "You can collect stamps here." }],
        }
      : {}),
    ...(profile.recoveryUrl ? { sharingProhibited: true } : {}),
    ...(liveUpdates
      ? {
          webServiceURL: profile.webServiceURL,
          authenticationToken: profile.authenticationToken,
        }
      : {}),
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: card.checkout,
        messageEncoding: "iso-8859-1",
        // Sweeto's poster prints the card code itself.
        ...(usePoster ? {} : { altText: card.code }),
      },
    ],
    storeCard: {
      ...(isSweeto ? { headerFields: [{ key: "kind", label: "", value: "Loyalty card" }] } : {}),
      secondaryFields: [firstField, next],
      backFields: [
        openCard,
        {
          key: "instructions",
          label: "How stamps work",
          value:
            "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.",
        },
        ...(brand.address
          ? [
              {
                key: "address",
                label: "Visit us",
                value: brand.address,
                ...(brand.mapUrl ? { attributedValue: passLink(brand.mapUrl, brand.address) } : {}),
              },
            ]
          : []),
        // Live passes tell the guest when a stamp lands; Wallet shows the message on the lock screen.
        liveUpdates ? { ...stampBalance, changeMessage: "Stamp balance: %@." } : stampBalance,
        {
          key: "balanceSource",
          label: liveUpdates ? "Live balance" : "Balance when saved",
          value: liveUpdates
            ? "Stamp progress updates automatically in Wallet."
            : "Open your browser card for the latest progress or download an updated pass.",
        },
        ...(profile.recoveryUrl
          ? [{ key: "venue", label: "Venue page", value: new URL(`/v/${brand.id}`, origin).href }]
          : []),
        { key: "support", label: "Papupay support", value: supportUrl },
      ],
    },
  };
  if (usePoster) {
    // Only the iOS 27 poster has a separate light green QR area.
    pass.footerBackgroundColor = rgb(sweetoCheckoutStock);
    pass.suppressHeaderDarkening = true;
    pass.posterGeneric = {
      headerFields: pass.storeCard.headerFields,
      primaryFields: [firstField, next],
      backFields: pass.storeCard.backFields,
    };
  }
  return pass;
};

const translations: Record<string, Record<string, string>> = {
  en: {},
  ar: {
    "Open my card": "فتح بطاقتي",
    "Your loyalty card": "بطاقة ولائك",
    "How stamps work": "طريقة جمع الأختام",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.":
      "يضيف الموظف الأختام عند الدفع. عندما تكتمل بطاقتك يمكنك استلام مكافأة عند نقطة البيع.",
    "Visit us": "زرنا",
    "Venue page": "صفحة المكان",
    "You can collect stamps here.": "يمكنك جمع الأختام هنا.",
    "Loyalty card": "بطاقة الولاء",
    "Use this card to try the checkout flow.": "استخدم هذه البطاقة لتجربة خطوات الدفع.",
    "Collect at": "اجمع الأختام في",
    "At checkout": "عند الدفع",
    "Show QR code": "عرض رمز QR",
    "Card code": "رمز البطاقة",
    "Reward in": "المتبقي للمكافأة",
    Reward: "المكافأة",
    Ready: "جاهزة",
    "Stamp balance": "رصيد الأختام",
    "Stamp balance: %@.": "رصيد الأختام %@.",
    "Live balance": "الرصيد الحالي",
    "Balance when saved": "الرصيد عند الحفظ",
    "Stamp progress updates automatically in Wallet.": "يتحدّث رصيد الأختام تلقائيًا في المحفظة.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.":
      "لتحديث البطاقة، أضفها من جديد بعد الحصول على ختم أو استلام مكافأة.",
    "Open your browser card for the latest progress or download an updated pass.":
      "افتح بطاقتك في المتصفح للاطّلاع على الرصيد الحالي أو نزّل بطاقة محدّثة.",
    "Show this QR code to collect stamps or redeem your reward.":
      "اعرض رمز QR لجمع الأختام أو استلام مكافأتك.",
    "Browser card": "البطاقة في المتصفّح",
    "Restore your card": "استعادة بطاقتك",
    "Open loyalty card": "فتح بطاقة الولاء",
    "Papupay support": "دعم PapuPay",
  },
  pl: {
    "Open my card": "Otwórz moją kartę",
    "Your loyalty card": "Twoja karta lojalnościowa",
    "How stamps work": "Jak zbierać pieczątki",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.":
      "Obsługa dodaje pieczątki przy kasie. Z pełną kartą możesz odebrać nagrodę przy ladzie.",
    "Visit us": "Adres lokalu",
    "Venue page": "Strona lokalu",
    "You can collect stamps here.": "Tu możesz zbierać pieczątki.",
    "Loyalty card": "Karta lojalnościowa",
    "Use this card to try the checkout flow.":
      "Użyj tej karty, aby przetestować obsługę przy kasie.",
    "Collect at": "Zbieraj w",
    "At checkout": "Przy kasie",
    "Show QR code": "Pokaż kod QR",
    "Card code": "Kod karty",
    "Reward in": "Do nagrody",
    Reward: "Nagroda",
    Ready: "Gotowa",
    "Stamp balance": "Liczba pieczątek",
    "Stamp balance: %@.": "Stan pieczątek: %@.",
    "Live balance": "Aktualne pieczątki",
    "Balance when saved": "Stan przy zapisie",
    "Stamp progress updates automatically in Wallet.":
      "Liczba pieczątek aktualizuje się automatycznie w Portfelu.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.":
      "Dodaj kartę ponownie po zebraniu pieczątki lub odebraniu nagrody, aby ją zaktualizować.",
    "Open your browser card for the latest progress or download an updated pass.":
      "Sprawdź aktualną liczbę pieczątek w przeglądarce lub pobierz kartę ponownie.",
    "Show this QR code to collect stamps or redeem your reward.":
      "Pokaż ten kod QR, aby zebrać pieczątki lub odebrać nagrodę.",
    "Browser card": "Karta w przeglądarce",
    "Restore your card": "Odzyskaj kartę",
    "Open loyalty card": "Otwórz kartę lojalnościową",
    "Papupay support": "Pomoc Papupay",
  },
  ru: {
    "Open my card": "Открыть мою карту",
    "Your loyalty card": "Ваша карта лояльности",
    "How stamps work": "Как получить отметку",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.":
      "При оплате сотрудник добавит отметку. Когда карта заполнится, заберите награду на кассе.",
    "Visit us": "Адрес заведения",
    "Venue page": "Страница заведения",
    "You can collect stamps here.": "Здесь можно получить отметку.",
    "Loyalty card": "Карта лояльности",
    "Use this card to try the checkout flow.":
      "Используйте эту карту, чтобы проверить обслуживание на кассе.",
    "Collect at": "Где собирать",
    "At checkout": "На кассе",
    "Show QR code": "Покажите QR-код",
    "Card code": "Код карты",
    "Reward in": "До награды",
    Reward: "Награда",
    Ready: "Готова",
    "Stamp balance": "Количество отметок",
    "Stamp balance: %@.": "Отметки: %@.",
    "Live balance": "Актуальные отметки",
    "Balance when saved": "Отметки при сохранении",
    "Stamp progress updates automatically in Wallet.":
      "Количество отметок обновляется в Wallet автоматически.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.":
      "Добавьте карту снова после получения отметки или награды, чтобы обновить её.",
    "Open your browser card for the latest progress or download an updated pass.":
      "Проверьте актуальные отметки в браузере или скачайте обновлённую карту.",
    "Show this QR code to collect stamps or redeem your reward.":
      "Покажите этот QR-код, чтобы получить отметки или забрать награду.",
    "Browser card": "Карта в браузере",
    "Restore your card": "Восстановить карту",
    "Open loyalty card": "Открыть карту лояльности",
    "Papupay support": "Поддержка Papupay",
  },
  uk: {
    "Open my card": "Відкрити мою картку",
    "Your loyalty card": "Ваша картка лояльності",
    "How stamps work": "Як збирати штампи",
    "Staff add stamps at checkout. When your card is full, you can redeem a reward at the counter.":
      "Під час оплати працівник додасть штамп. Заповніть картку й заберіть винагороду на касі.",
    "Visit us": "Адреса закладу",
    "Venue page": "Сторінка закладу",
    "You can collect stamps here.": "Тут можна отримати штамп.",
    "Loyalty card": "Картка лояльності",
    "Use this card to try the checkout flow.":
      "Скористайтеся цією карткою, щоб перевірити обслуговування на касі.",
    "Collect at": "Де збирати",
    "At checkout": "На касі",
    "Show QR code": "Покажіть QR-код",
    "Card code": "Код картки",
    "Reward in": "До винагороди",
    Reward: "Винагорода",
    Ready: "Готова",
    "Stamp balance": "Кількість штампів",
    "Stamp balance: %@.": "Штампи: %@.",
    "Live balance": "Поточна кількість штампів",
    "Balance when saved": "Штампи на час збереження",
    "Stamp progress updates automatically in Wallet.":
      "Кількість штампів у Wallet оновлюється автоматично.",
    "Add this pass again after collecting a stamp or claiming a reward to update it.":
      "Додайте картку знову після отримання штампа або винагороди, щоб оновити її.",
    "Open your browser card for the latest progress or download an updated pass.":
      "Перевірте кількість штампів у браузері або завантажте оновлену картку.",
    "Show this QR code to collect stamps or redeem your reward.":
      "Покажіть цей QR-код, щоб отримати штамп або забрати винагороду.",
    "Browser card": "Картка в браузері",
    "Restore your card": "Відновити картку",
    "Open loyalty card": "Відкрити картку лояльності",
    "Papupay support": "Підтримка Papupay",
  },
};

const stampWords: Record<string, Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }> =
  {
    ar: { few: "أختام", many: "ختمًا", other: "ختم" },
    en: { one: "stamp", other: "stamps" },
    pl: { one: "pieczątka", few: "pieczątki", other: "pieczątek" },
    ru: { one: "отметка", few: "отметки", other: "отметок" },
    uk: { one: "штамп", few: "штампи", other: "штампів" },
  };

const stampCount = (count: number, language = "en") => {
  if (language === "ar" && count === 1) return "ختم واحد";
  if (language === "ar" && count === 2) return "ختمان";
  const words = stampWords[language];
  const form = new Intl.PluralRules(language).select(count);
  return `${count} ${words[form] ?? words.other}`;
};

export interface BuildStorePassFilesOptions {
  logo?: Buffer | null;
}

export const buildStorePassFiles = async (
  brand: PassBrand,
  card: WalletCard,
  config: PassConfig,
  profile: PassProfile = {},
  { logo = null }: BuildStorePassFilesOptions = {},
) => {
  // A logo that can't be read is left off: the pass then shows the venue's name instead.
  const branded = logo
    ? await renderLogoArtwork(logo, passColors(brand.theme).body).catch(() => null)
    : null;
  const pass = storePassDocument(brand, card, config, profile, { hasLogo: Boolean(branded) });
  const inks = stripInks(brand.theme);
  const isSweeto = isSweetoPass(brand);
  const files = pass.posterGeneric ? [...artworkFiles, ...posterFiles] : artworkFiles;
  const images = await Promise.all(
    files.map(async (name): Promise<[string, Buffer] | null> => {
      if (pass.posterGeneric && (name.startsWith("artwork") || name.startsWith("strip"))) {
        // Sweeto's poster and strip, drawn for each of its six stamps.
        const stamps = Math.max(0, Math.min(sweetoPosterGoal, Math.trunc(card.stamps)));
        const variant = stamps ? name.replace(/^(artwork|strip)/, `$1-${stamps}`) : name;
        return [name, await walletAsset(`sweeto-${variant}`)];
      }
      if (name.startsWith("strip")) {
        const scale = Number(name.match(/@(\d)x/)?.[1] ?? 1);
        return [
          name,
          isSweeto
            ? renderStampSheet(card, scale, sweetoInks, "sweeto")
            : renderStampSheet(card, scale, inks),
        ];
      }
      // Sweeto's own logo and icon unless its dashboard has a logo.
      if (isSweeto && (!branded || name.startsWith("primaryLogo")))
        return [name, await walletAsset(`sweeto-${name}`)];
      if (branded) return branded.find(([file]) => file === name) ?? null;
      // Without a venue logo there is no header image (logoText shows the name) and the icon is PapuPay's.
      return name.startsWith("logo") ? null : [name, await walletAsset(name)];
    }),
  ).then((all) => all.filter((entry): entry is [string, Buffer] => entry !== null));
  const archive = new Map<string, Buffer>([
    ["pass.json", Buffer.from(JSON.stringify(pass))],
    ...images,
  ]);
  const remaining = Math.max(0, card.goal - card.stamps);
  const fields = [
    ...(pass.storeCard.headerFields ?? []),
    ...(pass.storeCard.primaryFields ?? []),
    ...pass.storeCard.secondaryFields,
    ...pass.storeCard.backFields,
  ];
  for (const [language, values] of Object.entries(translations)) {
    const localized: Record<string, string> = { [pass.description]: passTitle(brand, values) };
    for (const { relevantText } of pass.locations ?? [])
      localized[relevantText] = values[relevantText] ?? relevantText;
    for (const { label, value, changeMessage } of fields) {
      if (changeMessage && Object.hasOwn(values, changeMessage))
        localized[changeMessage] = values[changeMessage];
      if (Object.hasOwn(values, label)) localized[label] = values[label];
      if (Object.hasOwn(values, value)) localized[value] = values[value];
    }
    if (remaining > 0) localized[stampCount(remaining)] = stampCount(remaining, language);
    const cardAction = pass.storeCard.backFields[0];
    localized[cardAction.attributedValue!] = passLink(
      pass.appLaunchURL,
      values[cardAction.value] ?? cardAction.value,
    );
    const strings = Object.entries(localized)
      .map(([key, value]) => `${JSON.stringify(key)} = ${JSON.stringify(value)};`)
      .join("\n");
    archive.set(
      `${language}.lproj/pass.strings`,
      Buffer.from("\uFEFF" + strings + "\n", "utf16le"),
    );
  }
  return archive;
};

const withTempFolder = async <T>(work: (folder: string) => Promise<T>) => {
  const temp = await mkdtemp(join(tmpdir(), "papupay-wallet-"));
  try {
    return await work(temp);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
};

const current = (certificate: X509Certificate) => {
  const now = Date.now();
  return now >= Date.parse(certificate.validFrom) && now <= Date.parse(certificate.validTo);
};

const walletConfiguration = (env: Record<string, string | undefined>): WalletConfig | null => {
  const passTypeId = env.PAPUPAY_WALLET_PASS_TYPE_ID;
  const teamId = env.PAPUPAY_WALLET_TEAM_ID;
  const p12 = signingSource(env.PAPUPAY_WALLET_P12_BASE64, env.PAPUPAY_WALLET_P12_PATH);
  const wwdr = signingSource(env.PAPUPAY_WALLET_WWDR_BASE64, env.PAPUPAY_WALLET_WWDR_PATH);
  if (
    !/^pass\.[a-z0-9]+(?:[.-][a-z0-9]+)+$/i.test(passTypeId ?? "") ||
    !/^[A-Z0-9]{10}$/.test(teamId ?? "") ||
    !p12 ||
    !wwdr
  )
    return null;

  try {
    const url = new URL(env.PAPUPAY_WALLET_ORIGIN || "https://papupay.com");
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return {
      passTypeId: passTypeId!,
      teamId: teamId!,
      p12,
      wwdr,
      origin: url.origin,
      openssl: env.PAPUPAY_WALLET_OPENSSL || "openssl",
      p12Password: env.PAPUPAY_WALLET_P12_PASSWORD ?? "",
    };
  } catch {
    return null;
  }
};

const signingSource = (encoded: string | undefined, file: string | undefined) => {
  if (!encoded) return file;
  const data = encoded.replace(/\s/g, "");
  if (!data || data.length > 65_536) return null;
  const bytes = Buffer.from(data, "base64");
  return bytes.toString("base64") === data ? bytes : null;
};

const openssl = (config: WalletConfig, args: string[], password?: string) => {
  return run(config.openssl, args, {
    // Only what OpenSSL needs: no secrets from the server's environment.
    env: {
      PATH: process.env.PATH,
      ...(password === undefined ? {} : { PAPUPAY_PKPASS_PASSWORD: password }),
    } as unknown as NodeJS.ProcessEnv,
    timeout: 10_000,
    maxBuffer: 65_536,
    windowsHide: true,
  });
};

const loadSigningMaterial = async (config: WalletConfig): Promise<SigningMaterial | null> => {
  return withTempFolder(async (temp) => {
    const certificatePath = join(temp, "signer.pem");
    const keyPath = join(temp, "key.pem");
    const p12Path: string = Buffer.isBuffer(config.p12) ? join(temp, "signer.p12") : config.p12;
    if (Buffer.isBuffer(config.p12)) await writeFile(p12Path, config.p12, { mode: 0o600 });
    const extract = async (flags: string[]) => {
      const common = ["pkcs12", ...flags, "-in", p12Path, "-passin", "env:PAPUPAY_PKPASS_PASSWORD"];
      const results = await Promise.allSettled([
        openssl(
          config,
          [...common, "-clcerts", "-nokeys", "-out", certificatePath],
          config.p12Password,
        ),
        openssl(config, [...common, "-nocerts", "-nodes", "-out", keyPath], config.p12Password),
      ]);
      if (results.some(({ status }) => status === "rejected"))
        throw new Error("Pass credential extraction failed");
    };
    try {
      await extract([]);
    } catch {
      await extract(["-legacy"]);
    }

    const [pem, key, wwdrFile] = await Promise.all([
      readFile(/* turbopackIgnore: true */ certificatePath),
      readFile(/* turbopackIgnore: true */ keyPath),
      Buffer.isBuffer(config.wwdr)
        ? config.wwdr
        : readFile(/* turbopackIgnore: true */ config.wwdr),
    ]);
    const certificate = new X509Certificate(pem);
    const wwdr = new X509Certificate(wwdrFile);
    const subject = certificate.subject.split("\n");
    const hasPassType = ["UID", "userId", "0.9.2342.19200300.100.1.1"].some((name) =>
      subject.includes(`${name}=${config.passTypeId}`),
    );
    const hasTeam = subject.includes(`OU=${config.teamId}`);
    const chainLooksCorrect =
      wwdr.ca && wwdr.fingerprint256 === wwdrG4Fingerprint && certificate.checkIssued(wwdr);
    const publicKey = (value: KeyObject) => value.export({ type: "spki", format: "der" });
    if (
      !hasPassType ||
      !hasTeam ||
      !chainLooksCorrect ||
      !certificate.verify(wwdr.publicKey) ||
      !publicKey(certificate.publicKey).equals(publicKey(createPublicKey(key)))
    )
      return null;
    return { certificate, key, wwdr };
  });
};

export const signManifest = async (
  config: WalletConfig,
  material: SigningMaterial,
  manifest: Buffer,
) => {
  return withTempFolder(async (temp) => {
    const files = {
      manifest: join(temp, "manifest.json"),
      signer: join(temp, "signer.pem"),
      key: join(temp, "key.pem"),
      wwdr: join(temp, "wwdr.pem"),
      signature: join(temp, "signature"),
    };
    await Promise.all([
      writeFile(files.manifest, manifest, { mode: 0o600 }),
      writeFile(files.signer, material.certificate.toString(), { mode: 0o600 }),
      writeFile(files.key, material.key, { mode: 0o600 }),
      writeFile(files.wwdr, material.wwdr.toString(), { mode: 0o600 }),
    ]);
    await openssl(config, [
      "smime",
      "-sign",
      "-binary",
      "-in",
      files.manifest,
      "-signer",
      files.signer,
      "-inkey",
      files.key,
      "-certfile",
      files.wwdr,
      "-outform",
      "DER",
      "-out",
      files.signature,
    ]);
    return readFile(/* turbopackIgnore: true */ files.signature);
  });
};

export const createWalletSigner = (env: Record<string, string | undefined>) => {
  const config = walletConfiguration(env);
  const updateOrigin = config ? publicHttpsOrigin(env.PAPUPAY_WALLET_WEBSERVICE_ORIGIN) : null;
  let signingMaterial: Promise<SigningMaterial | null> | undefined;
  const material = async () => {
    if (!config) return null;
    signingMaterial ??= loadSigningMaterial(config).catch(() => null);
    const signer = await signingMaterial;
    return signer && current(signer.certificate) && current(signer.wwdr) ? signer : null;
  };
  const push = createApnsSender(material);
  const loadLogo = createLogoLoader(env);
  return {
    passTypeId: config?.passTypeId,
    updateOrigin,
    deliver: push.send,
    close: push.close,
    async available() {
      return Boolean(await material());
    },
    async issue(brand: PassBrand, card: WalletCard, profile?: PassProfile) {
      const signer = await material();
      if (!signer) return null;
      const logo = await loadLogo(brand.logoUrl);
      const files = await buildStorePassFiles(brand, card, config!, profile, { logo });
      return buildPassArchive(files, (manifest) => signManifest(config!, signer, manifest));
    },
  };
};
