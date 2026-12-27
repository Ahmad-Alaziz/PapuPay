import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import type { WalletCard } from "./types.ts";
import { publicHttpsOrigin, walletSerial, type PassBrand } from "./wallet.ts";

const issuerPattern = /^[1-9]\d{0,29}$/;
const walletApi = "https://walletobjects.googleapis.com/walletobjects/v1";
const tokenUrl = "https://oauth2.googleapis.com/token";
const programNames: Record<string, string> = {
  ar: "بطاقة الولاء",
  pl: "Karta lojalnościowa",
  ru: "Карта лояльности",
  uk: "Картка лояльності",
};
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

const signingMaterial = (
  json: string | undefined,
  path: string | undefined,
): { key: KeyObject; email: string } | null => {
  if (!json && !path) return null;
  try {
    const account = JSON.parse(json || readFileSync(/* turbopackIgnore: true */ path!, "utf8"));
    if (
      account.type !== "service_account" ||
      typeof account.client_email !== "string" ||
      !/^[\w.+-]+@[\w.-]+\.gserviceaccount\.com$/i.test(account.client_email)
    )
      return null;
    const key = createPrivateKey(account.private_key);
    if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048)
      return null;
    return { key, email: account.client_email };
  } catch {
    return null;
  }
};

interface GoogleClass {
  id: string;
  issuerName: string;
  programName: string;
  localizedProgramName: {
    defaultValue: { language: string; value: string };
    translatedValues: { language: string; value: string }[];
  };
  programLogo: {
    sourceUri: { uri: string };
    contentDescription: { defaultValue: { language: string; value: string } };
  };
  hexBackgroundColor: string;
  reviewStatus: string;
}

/** Each venue's Google Wallet class: its name, logo and colour, under PapuPay's single issuer account. */
export const googleClassFor = (issuer: string, brand: PassBrand, origin: string): GoogleClass => {
  const logo = brand.logoUrl
    ? new URL(brand.logoUrl, origin).href
    : new URL("/apple-icon.png", origin).href;
  return {
    id: `${issuer}.papupay-venue-${brand.id}`,
    issuerName: brand.name,
    programName: "Loyalty card",
    localizedProgramName: {
      defaultValue: { language: "en", value: "Loyalty card" },
      translatedValues: Object.entries(programNames).map(([language, value]) => ({
        language,
        value,
      })),
    },
    programLogo: {
      sourceUri: { uri: logo },
      contentDescription: { defaultValue: { language: "en", value: brand.name } },
    },
    hexBackgroundColor: /^#[0-9a-f]{6}$/i.test(brand.theme?.ink ?? "")
      ? brand.theme!.ink!.toLowerCase()
      : "#102e24",
    // Submitted for Google's review. If saved cards don't appear for guests, check the class's
    // status in the Google Pay & Wallet console.
    reviewStatus: "UNDER_REVIEW",
  };
};

const outdated = (current: Partial<GoogleClass>, wanted: GoogleClass) => {
  // Google can return only the localized default when it matches programName.
  const defaultName = current.localizedProgramName?.defaultValue;
  return (
    current.issuerName !== wanted.issuerName ||
    (current.programName ?? defaultName?.value) !== wanted.programName ||
    defaultName?.language !== wanted.localizedProgramName.defaultValue.language ||
    defaultName.value !== wanted.localizedProgramName.defaultValue.value ||
    current.programLogo?.sourceUri?.uri !== wanted.programLogo.sourceUri.uri ||
    current.hexBackgroundColor?.toLowerCase() !== wanted.hexBackgroundColor ||
    JSON.stringify(
      current.localizedProgramName?.translatedValues?.map(({ language, value }) => [
        language,
        value,
      ]),
    ) !==
      JSON.stringify(
        wanted.localizedProgramName.translatedValues.map(({ language, value }) => [
          language,
          value,
        ]),
      )
  );
};

/**
 * "Add to Google Wallet" links: a signed JWT with the venue's loyalty object, carrying the card's checkout QR.
 * Before signing, the venue's class is created or brought up to date through the Google Wallet API,
 * so a new venue needs no setup: one issuer ID and one service account serve every venue.
 */
export const createGoogleWalletSigner = (
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
) => {
  const origin = publicHttpsOrigin(env.PAPUPAY_GOOGLE_WALLET_ORIGIN ?? "https://papupay.com");
  const material = signingMaterial(
    env.PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON,
    env.PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH,
  );
  const issuer = issuerPattern.test(env.PAPUPAY_GOOGLE_WALLET_ISSUER_ID ?? "")
    ? env.PAPUPAY_GOOGLE_WALLET_ISSUER_ID!
    : null;
  // Server-only diagnostics. Never forward credentials or provider error bodies.
  const problems: string[] = [];
  if (!origin) problems.push("PAPUPAY_GOOGLE_WALLET_ORIGIN");
  if (!issuer) problems.push("PAPUPAY_GOOGLE_WALLET_ISSUER_ID");
  if (!material) problems.push("PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON");
  // Demo issuers also have valid credentials. Guard both the public button and
  // direct issuance until the Google Wallet team approves public distribution.
  const published =
    env.VERCEL_ENV !== "production" || env.PAPUPAY_GOOGLE_WALLET_PUBLISHED === "true";
  let token: { value: string; expires: number } | null = null;
  // Classes already in sync, by ID and content, so most saves make no API calls.
  const synced = new Map<string, string>();

  const signed = (claims: Record<string, unknown>) => {
    const content = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
    return `${content}.${sign("RSA-SHA256", Buffer.from(content), material!.key).toString("base64url")}`;
  };

  const accessToken = async () => {
    if (token && token.expires > Date.now() + 60_000) return token.value;
    const now = Math.floor(Date.now() / 1000);
    const assertion = signed({
      iss: material!.email,
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
      aud: tokenUrl,
      iat: now,
      exp: now + 3600,
    });
    const response = await fetchImpl(tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Google token request failed (${response.status})`);
    const body = (await response.json()) as { access_token: string; expires_in: number };
    token = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 };
    return token.value;
  };

  const ensureClass = async (brand: PassBrand) => {
    const wanted = googleClassFor(issuer!, brand, origin!);
    const fingerprint = JSON.stringify(wanted);
    if (synced.get(wanted.id) === fingerprint) return wanted.id;
    const headers = {
      authorization: `Bearer ${await accessToken()}`,
      "content-type": "application/json",
    };
    const url = `${walletApi}/loyaltyClass/${encodeURIComponent(wanted.id)}`;
    const current = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
    let write: Response | null = null;
    if (current.status === 404) {
      write = await fetchImpl(`${walletApi}/loyaltyClass`, {
        method: "POST",
        headers,
        body: JSON.stringify(wanted),
        signal: AbortSignal.timeout(8000),
      });
      // 409: another request created it first.
      if (write.status === 409) write = null;
    } else if (!current.ok) {
      throw new Error(`Google Wallet class lookup failed (${current.status})`);
    } else if (outdated((await current.json()) as Partial<GoogleClass>, wanted)) {
      write = await fetchImpl(url, {
        method: "PATCH",
        headers,
        body: JSON.stringify(wanted),
        signal: AbortSignal.timeout(8000),
      });
    }
    if (write && !write.ok) throw new Error(`Google Wallet class update failed (${write.status})`);
    synced.set(wanted.id, fingerprint);
    return wanted.id;
  };

  return {
    configurationProblems: () =>
      published ? problems.slice() : [...problems, "PAPUPAY_GOOGLE_WALLET_PUBLISHED"],
    async checkAccess() {
      if (problems.length) return "configuration";
      let bearer: string;
      try {
        bearer = await accessToken();
      } catch {
        return "authentication";
      }
      try {
        const response = await fetchImpl(
          `${walletApi}/loyaltyClass?issuerId=${issuer}&maxResults=1`,
          {
            headers: { Authorization: `Bearer ${bearer}` },
            signal: AbortSignal.timeout(8000),
          },
        );
        await response.body?.cancel();
        return response.ok ? "connected" : response.status === 403 ? "permission" : "issuer";
      } catch {
        return "unreachable";
      }
    },
    available() {
      return Boolean(published && origin && material && issuer);
    },
    async issue(brand: PassBrand, card: WalletCard) {
      if (!published || !origin || !material || !issuer) return null;
      const classId = await ensureClass(brand);

      const object: Record<string, unknown> = {
        id: `${issuer}.papupay-${walletSerial(brand, card)}`,
        classId,
        state: "ACTIVE",
        accountId: card.code,
        ...(brand.walletLocation ? { merchantLocations: [brand.walletLocation] } : {}),
        barcode: { type: "QR_CODE", value: card.checkout, alternateText: card.code },
      };
      const claims = {
        iss: material.email,
        aud: "google",
        typ: "savetowallet",
        iat: Math.floor(Date.now() / 1000),
        origins: [origin],
        payload: {
          loyaltyObjects: [object],
        },
      };
      // The card is a reusable checkout identity. Omitting the balance keeps the pass accurate without a sync service.
      const jwt = signed(claims);
      return jwt.length <= 1800 ? `https://pay.google.com/gp/v/save/${jwt}` : null;
    },
  };
};
