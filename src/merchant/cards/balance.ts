// How many stamps and rewards a card has, from its history and the rules the
// guest joined under. Pure functions: the card store and the tests share them.
//
// The history is replayed in order:
// - stamps are kept in lots with their own expiry date;
// - as soon as a card holds enough unexpired stamps, the oldest ones turn into
//   an earned reward, and anything above the goal carries over;
// - earned rewards never expire, redeemed ones are used up;
// - a REVERSAL cancels the event it points at, as if it never happened.

export interface BalanceEvent {
  id: string;
  kind: "STAMP" | "REDEEM" | "REVERSAL";
  stamps: number;
  createdAt: Date;
  expiresAt: Date | null;
  reversesId: string | null;
}

export interface Balance {
  /** Unexpired stamps towards the next reward. */
  stamps: number;
  goal: number;
  /** Earned and not yet given. */
  rewardsAvailable: number;
  rewardsEarned: number;
  rewardsRedeemed: number;
  /** Stamp events that count (not reversed). */
  visits: number;
  /** Total stamps awarded, excluding reversals. Expiry and redemption don't change it. */
  stampsEarned: number;
  /** When the soonest of the current stamps expires, if any do. */
  nextExpiry: Date | null;
  /** False if a reward was given that the history doesn't cover (only possible when testing a reversal). */
  consistent: boolean;
}

/** Events in the order they happened, without reversals and what they reversed. */
export const activeEvents = (events: BalanceEvent[], ignore?: string) => {
  const reversed = new Set(
    events.filter((event) => event.kind === "REVERSAL").map((event) => event.reversesId),
  );
  return events.filter(
    (event) => event.kind !== "REVERSAL" && !reversed.has(event.id) && event.id !== ignore,
  );
};

export const cardBalance = (
  events: BalanceEvent[],
  goal: number,
  now: Date,
  ignore?: string,
): Balance => {
  const lots: { count: number; expiresAt: Date | null }[] = [];
  let earned = 0;
  let redeemed = 0;
  let visits = 0;
  let stampsEarned = 0;
  let consistent = true;
  const dropExpired = (at: Date) => {
    for (let index = lots.length - 1; index >= 0; index--) {
      const expiresAt = lots[index].expiresAt;
      if (expiresAt && expiresAt.getTime() <= at.getTime()) lots.splice(index, 1);
    }
  };
  const held = () => lots.reduce((sum, lot) => sum + lot.count, 0);

  for (const event of activeEvents(events, ignore)) {
    dropExpired(event.createdAt);
    if (event.kind === "STAMP") {
      visits++;
      stampsEarned += event.stamps;
      if (event.stamps > 0) lots.push({ count: event.stamps, expiresAt: event.expiresAt });
      // Oldest stamps first: they're the ones closest to expiring.
      while (held() >= goal) {
        let needed = goal;
        while (needed > 0) {
          const take = Math.min(needed, lots[0].count);
          lots[0].count -= take;
          needed -= take;
          if (lots[0].count === 0) lots.shift();
        }
        earned++;
      }
    } else if (event.kind === "REDEEM") {
      if (earned - redeemed < 1) consistent = false;
      redeemed++;
    }
  }

  dropExpired(now);
  const expiries = lots.map((lot) => lot.expiresAt).filter((date): date is Date => date !== null);
  return {
    stamps: held(),
    goal,
    rewardsAvailable: Math.max(0, earned - redeemed),
    rewardsEarned: earned,
    rewardsRedeemed: redeemed,
    visits,
    stampsEarned,
    nextExpiry: expiries.length
      ? new Date(Math.min(...expiries.map((date) => date.getTime())))
      : null,
    consistent,
  };
};

/** The calendar day of a moment in the venue's time zone, e.g. "2026-11-30". */
export const venueDay = (at: Date, timeZone: string) => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
};

/** Stamps already given today (venue time), for the daily limit. */
export const stampsToday = (events: BalanceEvent[], now: Date, timeZone: string) => {
  const today = venueDay(now, timeZone);
  return activeEvents(events)
    .filter((event) => event.kind === "STAMP" && venueDay(event.createdAt, timeZone) === today)
    .reduce((sum, event) => sum + event.stamps, 0);
};

/** When stamps given at `at` expire: the same day of the month, `months` later (or the month's last day). */
export const stampExpiry = (at: Date, months: number | null) => {
  if (!months) return null;
  const result = new Date(at.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
};
