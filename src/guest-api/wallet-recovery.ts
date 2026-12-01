import { createHmac, timingSafeEqual } from "node:crypto";
import type { RateLimit, RecoveryEntry, WalletPassRow, WalletStore } from "./types.ts";
import { publicHttpsOrigin } from "./wallet.ts";

const year = 365 * 24 * 60 * 60 * 1000;
const throttleWindow = 15 * 60 * 1000;
const recoveryPattern = /^([\w-]{32})\.([1-9]\d{0,14})\.([\w-]{43})$/;

export interface CreateWalletRecoveryOptions {
  env: Record<string, string | undefined>;
  brand: { id: string };
  store: Pick<WalletStore, "restore" | "restoreBound" | "restoreLink">;
  rateLimit: RateLimit;
  clock?: () => number;
}

/**
 * Signed links that restore a card on another phone or browser, carried in the
 * card's Wallet pass. A link names the card's recovery entry and version, so
 * revoking (a new version) or expiry ends it.
 */
export const createWalletRecovery = ({
  env,
  brand,
  store,
  rateLimit,
  clock = Date.now,
}: CreateWalletRecoveryOptions) => {
  const input = env.PAPUPAY_RECOVERY_SECRET;
  const secret = typeof input === "string" && Buffer.byteLength(input) >= 32 ? input : null;
  const origin = secret ? publicHttpsOrigin(env.PAPUPAY_WALLET_RECOVERY_ORIGIN) : null;

  const signature = (entry: RecoveryEntry) => {
    const material = JSON.stringify([
      "wallet-recovery",
      brand.id,
      entry.card_id,
      entry.reference,
      entry.version,
      entry.expires_at,
    ]);
    return createHmac("sha256", secret!).update(material).digest("base64url");
  };

  const window = () => {
    const now = clock();
    return { now, expiresAt: now + year };
  };

  const current = async (checkout: string) => {
    const { now, expiresAt } = window();
    return (await store.restoreLink(checkout, now, expiresAt))!;
  };

  const pathFor = (entry: RecoveryEntry) => {
    const token = `${entry.reference}.${entry.version}.${signature(entry)}`;
    return `/v/${brand.id}/restore#token=${token}`;
  };

  const urlFor = (entry: RecoveryEntry) => new URL(pathFor(entry), origin!).href;

  const validate = async (
    input: unknown,
    remote?: string,
  ): Promise<
    { entry: RecoveryEntry | null; limited?: false } | { entry?: undefined; limited: true }
  > => {
    const now = clock();
    const match = typeof input === "string" ? recoveryPattern.exec(input) : null;
    const entry = match ? await store.restore(match[1]) : null;
    const valid =
      entry &&
      match &&
      timingSafeEqual(Buffer.from(match[3]), Buffer.from(signature(entry))) &&
      entry.version === Number(match[2]) &&
      entry.expires_at > now;
    const allowed = await rateLimit("recovery", remote ?? "unknown", Boolean(valid), {
      limit: 12,
      windowMs: throttleWindow,
      now,
    });
    return allowed ? { entry: valid ? entry : null } : { limited: true };
  };

  return {
    enabled: Boolean(secret),
    origin,
    issuanceWindow: () => (origin ? window() : undefined),
    url: async (checkout: string) => (origin ? urlFor(await current(checkout)) : undefined),
    async boundUrl(pass: Pick<WalletPassRow, "card_id" | "recovery_version">) {
      if (!origin || pass.recovery_version === null) return undefined;
      const entry = await store.restoreBound(pass.card_id, pass.recovery_version);
      return entry && entry.expires_at > clock() ? urlFor(entry) : undefined;
    },
    path: async (checkout: string) => pathFor(await current(checkout)),
    validate,
  };
};
