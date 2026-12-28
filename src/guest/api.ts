import type { Language } from "./catalog";
import type { PublishedLoyaltyRules } from "@/merchant/loyalty-rules";

export interface LoyaltyCard {
  rules?: PublishedLoyaltyRules;
  stampsEarned?: number;
  code: string;
  checkout: string;
  stamps: number;
  goal: number;
  rewardAvailable: boolean;
  visits: number;
  stampsExpireAt?: string | null;
  rewardsAvailable?: number;
  updatedAt: string;
}

export interface VenueStatus {
  features?: import("@/guest-api/types").GuestFeatures;
  menuItems?: import("@/guest-api/types").MenuItem[];
  bannerMode?: "full" | "cutout";
  instagram?: string | null;
  wifiUrl?: string | null;
  id: string;
  name: string;
  address: string;
  logoUrl: string;
  /** Sweeto's white logo, for its photo and cards; other venues have none. */
  logoWhiteUrl?: string | null;
  photoUrl: string;
  /** Sweeto's default cover: the chocolate sauce running off the cake. */
  photoMotion?: "sauce-drip" | "chocolate-drip" | null;
  photoDrip?: { x: number; y?: number; width?: number; color: string };
  mapUrl?: string;
  /** Sweeto's printed menu, when its dashboard has no menu PDF. */
  menuImageUrl?: string | null;
  menuFallback?: string | null;
  dessertKcalPerServing?: Record<string, number>;
  theme: {
    background: string;
    ink: string;
    accent: string;
    muted: string;
    surface: string;
    font: string;
    customFont?: string;
    motionTheme?: "default" | "berry" | "forest";
  };
  wifi?: { ssid: string; security: "WPA" | "WEP" | "nopass"; hidden: boolean };
  reviewUrl: string | null;
  menuPdf?: Partial<Record<Language, string | null>>;
  /** The loyalty programme guests join, from the dashboard; absent when there's none. */
  loyalty?: VenueLoyalty;
}

/** A programme's name and reward, as the merchant wrote them. */
export interface ProgramText {
  name: string;
  reward: string;
}

export interface VenueLoyalty extends PublishedLoyaltyRules {
  /** The programme's wording, under `pl` (older programmes may carry other keys, unused). */
  text: (Partial<Record<Language, ProgramText>> & { pl: ProgramText }) | null;
  /** What an earned stamp shows (src/guest/home/stamp-icons.tsx). */
  stampIcon?: string;
}

export class GuestRequestError extends Error {
  constructor(readonly status: number) {
    super(`Request failed: ${status}`);
  }
}

export const isGuestServiceUnavailable = (error: unknown) => {
  return error instanceof GuestRequestError && (error.status === 502 || error.status === 503);
};

export const guestRequest = async <T>(path: string, init?: RequestInit): Promise<T> => {
  // Bound passive reads on weak connections. A timed-out read can offer retry.
  // Never interrupt a join, redemption or other write with this timer.
  const caller = init?.signal;
  const signal =
    (!init?.method || init.method === "GET") && typeof AbortSignal.any === "function"
      ? AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(15000)])
      : caller;
  const response = await fetch(path, {
    ...init,
    signal,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new GuestRequestError(response.status);
  }
  return response.json() as Promise<T>;
};
