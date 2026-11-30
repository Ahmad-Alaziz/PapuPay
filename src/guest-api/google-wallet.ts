import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import type { WalletCard } from "./types.ts";
import { publicHttpsOrigin, walletSerial, type PassBrand } from "./wallet.ts";

const classPattern = /^([1-9]\d{0,29})\.[a-z0-9._-]{1,100}$/i;
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

function signingMaterial(json: string | undefined, path: string | undefined): { key: KeyObject; email: string } | null {
  if (!json && !path) return null;
  try {
    const account = JSON.parse(json || readFileSync(/* turbopackIgnore: true */ path!, "utf8"));
    if (account.type !== "service_account" || typeof account.client_email !== "string"
      || !/^[\w.+-]+@[\w.-]+\.gserviceaccount\.com$/i.test(account.client_email)) return null;
    const key = createPrivateKey(account.private_key);
    if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return null;
    return { key, email: account.client_email };
  } catch {
    return null;
  }
}

/** "Add to Google Wallet" links: a signed JWT with the venue's loyalty object, carrying the card's checkout QR. */
export function createGoogleWalletSigner(env: Record<string, string | undefined>) {
  const origin = publicHttpsOrigin(env.PAPUPAY_GOOGLE_WALLET_ORIGIN ?? "https://papupay.com");
  const material = signingMaterial(env.PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_JSON, env.PAPUPAY_GOOGLE_WALLET_SERVICE_ACCOUNT_PATH);

  return {
    available(classId: string | undefined) {
      return Boolean(origin && material && classPattern.test(classId ?? ""));
    },
    issue(classId: string | undefined, brand: PassBrand, card: WalletCard) {
      const issuer = typeof classId === "string" && classPattern.exec(classId)?.[1];
      if (!origin || !material || !issuer) return null;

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
      function signedToken() {
        const content = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
        return `${content}.${sign("RSA-SHA256", Buffer.from(content), material!.key).toString("base64url")}`;
      }
      if (brand.id === "sweeto" && brand.photoUrl === "/assets/sweeto/matylda-puddle.webp") {
        object.heroImage = {
          sourceUri: { uri: new URL("/assets/sweeto/wallet-matylda.jpg", origin).href },
          contentDescription: { defaultValue: { language: "pl", value: "Matylda czekoladowa w pudełku Sweeto" } },
        };
      }
      let jwt = signedToken();
      if (jwt.length > 1800 && object.heroImage) {
        delete object.heroImage;
        jwt = signedToken();
      }
      return jwt.length <= 1800 ? `https://pay.google.com/gp/v/save/${jwt}` : null;
    },
  };
}
