import type { Language } from "./catalog";

export interface LoyaltyCard {
  code: string;
  checkout: string;
  stamps: number;
  goal: number;
  rewardAvailable: boolean;
  visits: number;
  updatedAt: string;
}

export interface VenueStatus {
  id: string;
  name: string;
  address: string;
  logoUrl: string;
  logoWhiteUrl?: string;
  photoUrl: string;
  mapUrl?: string;
  theme: {
    background: string;
    ink: string;
    accent: string;
    muted: string;
    surface: string;
    font: string;
    motionTheme?: "default" | "berry" | "forest";
  };
  wifi?: { ssid: string; security: "WPA" | "WEP" | "nopass"; hidden: boolean };
  reviewUrl: string | null;
  menuPdf?: Partial<Record<Language, string | null>>;
  /** The loyalty programme guests join, from the dashboard; absent when there's none. */
  loyalty?: VenueLoyalty;
}

/** A programme's display text in one language. */
export interface ProgramText {
  name: string;
  description: string;
  reward: string;
}

export interface VenueLoyalty {
  version: number;
  stampsRequired: number;
  /** Display text per language; Polish is always present. */
  text: (Partial<Record<Language, ProgramText>> & { pl: ProgramText }) | null;
}

class GuestRequestError extends Error {
  constructor(readonly status: number) {
    super(`Request failed: ${status}`);
  }
}

export const isGuestServiceUnavailable = (error: unknown) => {
  return error instanceof GuestRequestError && (error.status === 502 || error.status === 503);
};

export const guestRequest = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new GuestRequestError(response.status);
  }
  return response.json() as Promise<T>;
};
