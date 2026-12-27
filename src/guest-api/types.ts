// Shapes shared by the guest API, Wallet code and the dashboard's card store
// (src/merchant/cards/store.ts), which implements GuestStore.
import type { PublishedLoyaltyRules } from "../merchant/loyalty-rules";

/** What a Wallet pass and the guest apps show of a card. */
export interface WalletCard {
  code: string;
  checkout: string;
  stamps: number;
  goal: number;
}

/** A card as the guest API returns it. */
export interface GuestCard extends WalletCard {
  rules?: PublishedLoyaltyRules;
  stampsEarned?: number;
  rewardAvailable: boolean;
  rewardsAvailable?: number;
  visits?: number;
  stampsExpireAt?: string | null;
  updatedAt?: string;
}

// Rows from the Wallet tables (snake_case, as the SQL returns them). BIGINT
// columns arrive as strings.
export interface WalletPassRow {
  serial: string;
  card_id: string;
  auth_token: string;
  revision: string;
  updated_at: string;
  issued_revision: string;
  recovery_version: string | number | null;
}

export interface RecoveryEntry {
  card_id: string;
  reference: string;
  version: number;
  expires_at: number;
}

export interface NotificationJob {
  pass_type: string;
  device_hash: string;
  lease_id: string;
  revision: string;
  attempts: number;
  push_token: string;
  registration: string;
}

export type PushOutcome = "sent" | "retry" | "unregistered";
export interface PushResult {
  outcome: PushOutcome;
  status?: number;
  afterMs?: number;
}

export interface WalletStore {
  pass(type: string, serial: string): Promise<WalletPassRow | null>;
  card(entry: { card_id: string }): Promise<GuestCard | null>;
  snapshot(
    type: string,
    serial: string,
  ): Promise<{ entry: WalletPassRow; card: GuestCard | null } | null>;
  issue(
    type: string,
    serial: string,
    checkout: string,
    options?: { recoveryWindow?: { now: number; expiresAt: number } },
  ): Promise<WalletPassRow | null>;
  register(type: string, serial: string, device: string, token: string): Promise<boolean>;
  unregister(type: string, serial: string, device: string): Promise<void>;
  updated(
    type: string,
    device: string,
    since: number,
  ): Promise<{ serial: string; revision: string }[]>;
  claim(type: string, now: number, duration: number): Promise<NotificationJob | null>;
  settle(job: NotificationJob, result: PushOutcome, dueAt?: number): Promise<void>;
  restore(reference: string): Promise<RecoveryEntry | null>;
  restoreBound(cardId: string, version: number | string): Promise<RecoveryEntry | null>;
  restoreLink(checkout: string, now: number, expiresAt: number): Promise<RecoveryEntry | null>;
  recover(
    reference: string,
    version: number | string,
    sessionHash: string,
    expiresAt: number,
    now?: number,
  ): Promise<GuestCard | null>;
  revoke(checkout: string): Promise<void>;
}

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  now?: number;
}

export type RateLimit = (
  scope: string,
  key: string,
  valid: boolean,
  options: RateLimitOptions,
) => Promise<boolean>;

/** One venue's cards, as the guest API uses them. */
export interface GuestStore {
  wallet: WalletStore;
  guest(token: string | null): Promise<GuestCard | null>;
  createGuest(
    token: string,
    expiresAt: number,
    expectedVersion?: number,
  ): Promise<GuestCard | null>;
  submitFeedback?(message: string): Promise<unknown>;
  countReviewClick(): Promise<unknown>;
  rateLimit: RateLimit;
}

/** A live venue from the merchant dashboard (see src/merchant/guest-catalog.ts). */
export interface LiveVenue {
  venueId: string;
  settings: VenueSettings;
  wifi: { ssid: string; security: string; password: string; hidden: string } | null;
  loyalty: unknown;
  /** Changes whenever anything guests see changes. */
  stamp: string;
}

/** What a venue configures; guestBrand() turns it into what the apps show. */
export interface GuestFeatures {
  menu: boolean;
  loyalty: boolean;
  wifi: boolean;
  instagram?: boolean;
  feedback: boolean;
  reviews: boolean;
}

export interface MenuItem {
  priceMinor?: number | null;
  currency?: string;
  soldOut?: boolean;
  category?: string;
  summary?: string;
  translations?: Partial<
    Record<
      "en" | "ru" | "uk" | "ar",
      { name: string; summary: string; description: string; category?: string }
    >
  >;
  id: string;
  name: string;
  description: string;
  kcal: number | null;
  allergens: string;
  photoUrl: string | null;
}

export interface VenueSettings {
  features?: GuestFeatures;
  menuItems?: MenuItem[];
  bannerMode?: "full" | "cutout";
  instagram?: string | null;
  wifiUrl?: string | null;
  id: string;
  name: string;
  address?: string;
  mapUrl?: string | null;
  logoWhiteUrl?: string | null;
  logoUrl?: string | null;
  photoUrl?: string | null;
  walletLocation?: { latitude: number; longitude: number } | null;
  theme?: { motionTheme?: string; font?: string } & Partial<
    Record<"background" | "ink" | "accent" | "muted" | "surface", string>
  >;
  reviewUrl?: string | null;
  menuPdf?: Partial<Record<"pl" | "en" | "ru" | "uk" | "ar", string | null>>;
}
