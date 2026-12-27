import { describe, expect, it } from "vitest";
import { cardBalance, stampExpiry, stampsToday, venueDay, type BalanceEvent } from "./balance";

let next = 0;
const at = (iso: string) => new Date(iso);
const stamp = (iso: string, stamps = 1, expiresAt: string | null = null): BalanceEvent => ({
  id: `e${++next}`,
  kind: "STAMP",
  stamps,
  createdAt: at(iso),
  expiresAt: expiresAt ? at(expiresAt) : null,
  reversesId: null,
});
const redeem = (iso: string): BalanceEvent => ({
  id: `e${++next}`,
  kind: "REDEEM",
  stamps: 0,
  createdAt: at(iso),
  expiresAt: null,
  reversesId: null,
});
const reversal = (iso: string, target: BalanceEvent): BalanceEvent => ({
  id: `e${++next}`,
  kind: "REVERSAL",
  stamps: 0,
  createdAt: at(iso),
  expiresAt: null,
  reversesId: target.id,
});
const now = at("2026-12-01T12:00:00Z");

describe("cardBalance", () => {
  it("counts stamps towards the goal", () => {
    const balance = cardBalance(
      [stamp("2026-11-01T10:00:00Z"), stamp("2026-11-02T10:00:00Z", 2)],
      6,
      now,
    );
    expect(balance).toMatchObject({
      stamps: 3,
      stampsEarned: 3,
      goal: 6,
      rewardsAvailable: 0,
      visits: 2,
    });
  });

  it("turns a full card into a reward and carries extra stamps over", () => {
    const balance = cardBalance(
      [stamp("2026-11-01T10:00:00Z", 4), stamp("2026-11-02T10:00:00Z", 5)],
      6,
      now,
    );
    expect(balance).toMatchObject({ stamps: 3, rewardsAvailable: 1, rewardsEarned: 1 });
  });

  it("can earn several rewards from one large purchase", () => {
    expect(cardBalance([stamp("2026-11-01T10:00:00Z", 13)], 6, now)).toMatchObject({
      stamps: 1,
      rewardsAvailable: 2,
    });
  });

  it("uses a reward up when it's given", () => {
    const events = [stamp("2026-11-01T10:00:00Z", 6), redeem("2026-11-02T10:00:00Z")];
    expect(cardBalance(events, 6, now)).toMatchObject({
      stamps: 0,
      rewardsAvailable: 0,
      rewardsRedeemed: 1,
      consistent: true,
    });
  });

  it("drops expired stamps, but earned rewards stay", () => {
    const events = [
      stamp("2026-01-01T10:00:00Z", 6, "2026-04-01T10:00:00Z"),
      stamp("2026-02-01T10:00:00Z", 2, "2026-05-01T10:00:00Z"),
    ];
    // The first six became a reward before expiring; the last two expired in May.
    expect(cardBalance(events, 6, now)).toMatchObject({
      stamps: 0,
      rewardsAvailable: 1,
      stampsEarned: 8,
    });
  });

  it("doesn't let expired stamps count towards a reward", () => {
    const events = [
      stamp("2026-01-01T10:00:00Z", 5, "2026-02-01T10:00:00Z"),
      stamp("2026-03-01T10:00:00Z", 1, "2026-06-01T10:00:00Z"),
    ];
    expect(cardBalance(events, 6, now)).toMatchObject({ stamps: 0, rewardsAvailable: 0 });
    expect(cardBalance(events, 6, at("2026-03-02T00:00:00Z"))).toMatchObject({
      stamps: 1,
      rewardsAvailable: 0,
    });
  });

  it("uses the oldest stamps first and reports the next expiry", () => {
    const events = [
      stamp("2026-11-01T10:00:00Z", 3, "2027-02-01T10:00:00Z"),
      stamp("2026-11-20T10:00:00Z", 4, "2027-02-20T10:00:00Z"),
    ];
    const balance = cardBalance(events, 6, now);
    expect(balance).toMatchObject({ stamps: 1, rewardsAvailable: 1 });
    expect(balance.nextExpiry?.toISOString()).toBe("2027-02-20T10:00:00.000Z");
  });

  it("ignores reversed events", () => {
    const wrong = stamp("2026-11-02T10:00:00Z", 3);
    const events = [stamp("2026-11-01T10:00:00Z"), wrong, reversal("2026-11-02T10:05:00Z", wrong)];
    expect(cardBalance(events, 6, now)).toMatchObject({ stamps: 1, visits: 1, stampsEarned: 1 });
  });

  it("flags a reversal that would leave a given reward uncovered", () => {
    const big = stamp("2026-11-01T10:00:00Z", 6);
    const events = [big, redeem("2026-11-02T10:00:00Z")];
    expect(cardBalance(events, 6, now, big.id).consistent).toBe(false);
  });
});

describe("daily limit and expiry dates", () => {
  it("counts today's stamps in the venue's time zone", () => {
    const events = [
      stamp("2026-11-30T23:30:00Z", 2), // 1 December, 00:30 in Warsaw
      stamp("2026-12-01T08:00:00Z", 1),
      stamp("2026-11-30T21:00:00Z", 5), // 30 November, 22:00 in Warsaw
    ];
    expect(venueDay(at("2026-11-30T23:30:00Z"), "Europe/Warsaw")).toBe("2026-12-01");
    expect(stampsToday(events, now, "Europe/Warsaw")).toBe(3);
  });

  it("expires stamps the same day some months later, or at the end of a shorter month", () => {
    expect(stampExpiry(at("2026-01-15T10:00:00Z"), 3)?.toISOString()).toBe(
      "2026-04-15T10:00:00.000Z",
    );
    expect(stampExpiry(at("2026-01-31T10:00:00Z"), 1)?.toISOString()).toBe(
      "2026-02-28T10:00:00.000Z",
    );
    expect(stampExpiry(at("2026-01-31T10:00:00Z"), null)).toBeNull();
  });
});
