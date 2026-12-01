import { useCallback, useEffect, useRef, useState } from "react";
import { observeStampBalance } from "./stampObservation";
import { guestRequest, isGuestServiceUnavailable, type LoyaltyCard } from "./api";
import { readWalletAvailability, type WalletAvailability } from "./walletAvailability";

// The guest's loyalty card at a venue: loading it, joining, noticing new stamps
// and finding the Wallet passes. The home screen's card (both its sides) uses it.

interface CardResponse {
  card: LoyaltyCard | null;
}

export type CardStatus = "loading" | "ready" | "error" | "unavailable";

// Keep creation shared if the guest taps twice or the card flips mid-request.
const pendingJoins = new Map<string, Promise<CardResponse>>();
const joinCard = (cardPath: string) => {
  const pending = pendingJoins.get(cardPath);
  if (pending) return pending;
  const request = guestRequest<CardResponse>(cardPath, {
    method: "POST",
  }).finally(() => {
    pendingJoins.delete(cardPath);
  });
  pendingJoins.set(cardPath, request);
  return request;
};

export interface LoyaltyCardState {
  card: LoyaltyCard | null;
  status: CardStatus;
  /** The last refresh failed; the card shows its last known balance. */
  stale: boolean;
  /** Stamps that just landed, with a key that changes for each new batch. */
  receipt: { count: number; key: string } | null;
  refreshing: boolean;
  joining: boolean;
  /** The Wallet passes for this card, once known. */
  wallet: WalletAvailability | null;
  reload: () => void;
  join: () => Promise<boolean>;
}

/**
 * Loads the card for `apiBase` (null: no venue). While `watching` (the card's
 * back is showing its code), it polls, so a stamp given at the counter appears.
 */
export const useLoyaltyCard = (apiBase: string | null, watching: boolean): LoyaltyCardState => {
  const cardPath = apiBase ? `${apiBase}/loyalty/card` : null;
  const [card, setCard] = useState<LoyaltyCard | null>(null);
  const [status, setStatus] = useState<CardStatus>("loading");
  const [stale, setStale] = useState(false);
  const [receipt, setReceipt] = useState<LoyaltyCardState["receipt"]>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [wallet, setWallet] = useState<{ path: string; code: string; pass: WalletAvailability }>();
  const current = useRef<LoyaltyCard | null>(null);
  const request = useRef(0);
  const pending = useRef<AbortController | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!apiBase || !cardPath) return;
      if (silent && pending.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      const id = ++request.current;
      if (!silent) setRefreshing(true);
      try {
        const { card: next } = await (pendingJoins.get(cardPath) ??
          guestRequest<CardResponse>(cardPath, { signal: controller.signal }));
        if (id !== request.current) return;
        const previous = current.current;
        const isVisibleRequest = () => id === request.current && !document.hidden;
        // Only a visible page records what the guest has seen, so a stamp
        // given while it was hidden still gets its confirmation.
        if (!isVisibleRequest()) return;
        const observation = await observeStampBalance(apiBase, next, isVisibleRequest);
        if (id !== request.current || document.hidden) return;
        if (observation?.kind === "stale" && next) {
          // Keep the newer confirmed balance and the server-supplied scannable QR.
          const { goal, visits, stamps } = observation.previous;
          const last = { ...next, stamps, visits, goal, rewardAvailable: stamps === goal };
          current.current = last;
          setCard(last);
          setStatus("ready");
          setStale(true);
          setReceipt(null);
          return;
        }
        const gained = observation?.kind === "earned" ? observation.count : 0;
        if (gained && next) {
          setReceipt({ count: gained, key: next.visits + "-" + next.updatedAt });
        } else if (
          !next ||
          next.checkout !== previous?.checkout ||
          next.stamps !== previous.stamps
        ) {
          setReceipt(null);
        }
        current.current = next;
        setCard(next);
        setStatus("ready");
        setStale(false);
      } catch (failure) {
        if (id === request.current && !controller.signal.aborted) {
          if (current.current) {
            setReceipt(null);
            setStale(true);
          } else if (!silent)
            setStatus(isGuestServiceUnavailable(failure) ? "unavailable" : "error");
        }
      } finally {
        if (pending.current === controller) pending.current = null;
        if (id === request.current) setRefreshing(false);
      }
    },
    [apiBase, cardPath],
  );

  // A different venue starts from an empty card, then loads its own.
  useEffect(() => {
    current.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCard(null);
    setStatus("loading");
    setReceipt(null);
    setJoining(false);
    setStale(false);
    void load();
    const visibilityChanged = () => {
      if (document.hidden) setReceipt(null);
      else void load();
    };
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      request.current += 1;
      pending.current?.abort();
      pending.current = null;
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [load]);

  // While the code is on screen, watch for the stamp the counter gives.
  useEffect(() => {
    if (!watching) return;
    const poll = () => {
      if (current.current && !document.hidden) void load(true);
    };
    const id = window.setInterval(poll, 3000);
    return () => window.clearInterval(id);
  }, [load, watching]);

  const cardCode = card?.code;
  useEffect(() => {
    if (!apiBase || !cardCode) return;
    const controller = new AbortController();
    const settle = (pass: unknown) => {
      if (!controller.signal.aborted)
        setWallet({ path: apiBase, code: cardCode, pass: readWalletAvailability(pass, apiBase) });
    };
    void guestRequest<unknown>(`${apiBase}/loyalty/wallet`, { signal: controller.signal })
      .then(settle)
      .catch(() => settle(null));
    return () => controller.abort();
  }, [apiBase, cardCode]);

  useEffect(() => {
    if (!receipt) return;
    const id = window.setTimeout(() => setReceipt(null), 4200);
    return () => window.clearTimeout(id);
  }, [receipt]);

  const join = async () => {
    if (!apiBase || !cardPath) return false;
    const id = ++request.current;
    setJoining(true);
    setStale(false);
    try {
      const { card: created } = await joinCard(cardPath);
      if (id !== request.current) return false;
      if (!created) throw new Error("Missing card");
      await observeStampBalance(apiBase, created, () => id === request.current && !document.hidden);
      if (id !== request.current) return false;
      current.current = created;
      setCard(created);
      setStatus("ready");
      return true;
    } catch (failure) {
      if (id === request.current) {
        if (isGuestServiceUnavailable(failure)) setStatus("unavailable");
        else setStale(true);
      }
      return false;
    } finally {
      if (id === request.current) setJoining(false);
    }
  };

  return {
    card,
    status,
    stale,
    receipt,
    refreshing,
    joining,
    wallet:
      !stale && wallet && wallet.path === apiBase && wallet.code === cardCode ? wallet.pass : null,
    reload: () => void load(),
    join,
  };
};
