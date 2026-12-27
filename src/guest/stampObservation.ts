import type { LoyaltyCard } from "./api";

interface Checkpoint extends Pick<LoyaltyCard, "stamps" | "goal" | "visits" | "stampsEarned"> {
  membership: string;
  updated: number;
}
type Change =
  { kind: "quiet" } | { kind: "earned"; count: number } | { kind: "stale"; previous: Checkpoint };

const quiet: Change = { kind: "quiet" };
const memory = new Map<string, Checkpoint>();
const unsaved = new Set<string>();

const validCounts = ({
  stamps,
  goal,
  visits,
  stampsEarned,
}: Omit<Checkpoint, "membership" | "updated">) => {
  // Old checkpoints only tracked visits. A single purchase can earn multiple stamps.
  const earned = stampsEarned ?? visits;
  return (
    [stamps, goal, visits, earned].every(Number.isSafeInteger) &&
    goal > 0 &&
    stamps >= 0 &&
    stamps <= goal &&
    visits >= 0 &&
    earned >= visits &&
    earned >= stamps
  );
};

const read = (key: string, persistent: boolean): Checkpoint | undefined => {
  if (persistent && !unsaved.has(key)) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return undefined;
      const value = JSON.parse(raw) as Checkpoint;
      if (
        typeof value.membership === "string" &&
        validCounts(value) &&
        Number.isSafeInteger(value.updated)
      )
        return value;
    } catch {
      /* Private browsing can restrict storage. */
    }
  }
  return memory.get(key);
};

const write = (key: string, value: Checkpoint | undefined, persistent: boolean) => {
  if (value) memory.set(key, value);
  else memory.delete(key);
  if (!persistent) return;
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
    unsaved.delete(key);
  } catch {
    // A readable but quota-limited store may still contain an older observation.
    unsaved.add(key);
  }
};

// Record only balances actually presented on checkout or in the simulation.
// localStorage is origin-scoped. Each venue has one current membership checkpoint.
export const observeStampBalance = async (
  apiBase: string,
  card: LoyaltyCard | null,
  isCurrent: () => boolean,
): Promise<Change> => {
  const key = "papupay.observed-stamps.v1." + apiBase;
  let persistent = !!globalThis.crypto?.subtle;
  let next: Checkpoint | undefined;
  if (card) {
    const updated = Date.parse(card.updatedAt);
    if (
      !card.checkout ||
      !validCounts(card) ||
      !Number.isSafeInteger(updated) ||
      card.rewardAvailable !== (card.stamps === card.goal)
    )
      return quiet;
    let digest: ArrayBuffer | undefined;
    if (persistent) {
      try {
        digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(apiBase + "|" + card.checkout),
        );
      } catch {
        persistent = false;
      }
    }
    // In an insecure local preview, keep the membership comparison in page memory only.
    const membership = digest
      ? Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
      : card.checkout;
    next = {
      membership,
      stamps: card.stamps,
      stampsEarned: card.stampsEarned,
      visits: card.visits,
      goal: card.goal,
      updated,
    };
  }
  const record = (): Change => {
    if (!isCurrent()) return quiet;
    if (!next) {
      write(key, undefined, true);
      return quiet;
    }
    const previous = read(key, persistent);
    if (previous?.membership === next.membership && next.updated < previous.updated) {
      return { kind: "stale", previous };
    }
    if (
      previous?.membership === next.membership &&
      previous.updated === next.updated &&
      previous.stamps === next.stamps &&
      previous.stampsEarned === next.stampsEarned &&
      previous.visits === next.visits &&
      previous.goal === next.goal &&
      !unsaved.has(key)
    )
      return quiet;
    write(key, next, persistent);
    if (!previous || previous.membership !== next.membership || previous.goal !== next.goal)
      return quiet;
    if (next.stampsEarned !== undefined && previous.stampsEarned !== undefined) {
      const count = next.stampsEarned - previous.stampsEarned;
      return count > 0 ? { kind: "earned", count } : quiet;
    }
    const gained = next.stamps - previous.stamps;
    return gained > 0 && next.visits - previous.visits === gained
      ? { kind: "earned", count: gained }
      : quiet;
  };
  // Serialize the read and write when two visible tabs receive the same stamp.
  try {
    if (globalThis.navigator?.locks) return await navigator.locks.request(key, record);
  } catch {
    /* Some browsing modes restrict Web Locks. */
  }
  return record();
};
