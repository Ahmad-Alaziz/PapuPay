import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The card store against a real PostgreSQL with the Prisma migrations applied:
//   PAPUPAY_CARDS_TEST_DATABASE_URL=postgresql://… npx vitest run src/merchant/cards
// Skipped without it. Never point it at a database with real data.
const url = process.env.PAPUPAY_CARDS_TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

type Store = ReturnType<typeof import("./store").openCardStore>;
type Rules = Partial<{
  stampsRequired: number;
  earnMethod: "PER_PURCHASE" | "PER_ITEM" | "PER_AMOUNT";
  amountPerStampMinor: number | null;
  maxPerTransaction: number | null;
  maxPerDay: number | null;
  expiryMonths: number | null;
  requireReceipt: boolean;
}>;

describe.skipIf(!url)("card store (PostgreSQL)", () => {
  let db: typeof import("@/merchant/db").db;
  let openCardStore: typeof import("./store").openCardStore;
  let actor: { id: string; role: string };
  const organizationIds: string[] = [];

  beforeAll(async () => {
    ({ db } = await import("@/merchant/db"));
    ({ openCardStore } = await import("./store"));
    const user = await db.user.create({ data: { email: `cards-${randomUUID()}@example.test` } });
    actor = { id: user.id, role: "STAFF" };
  });

  afterAll(async () => {
    if (!db) return;
    await db.venue
      .deleteMany({ where: { organizationId: { in: organizationIds } } })
      .catch(() => {});
    await db.$disconnect();
  });

  /** A venue with a loyalty programme on the given rules, and a guest card on it. */
  const venueWithCard = async (rules: Rules = {}) => {
    const slug = `cards-${randomBytes(4).toString("hex")}`;
    const organization = await db.organization.create({ data: { name: slug, slug } });
    organizationIds.push(organization.id);
    const venue = await db.venue.create({
      data: { organizationId: organization.id, slug, name: slug, status: "LIVE" },
    });
    const program = await db.loyaltyProgram.create({
      data: {
        venueId: venue.id,
        copy: { pl: { name: "Kawa", reward: "kawa", description: "" } },
        stampsRequired: rules.stampsRequired ?? 6,
        completedSteps: [],
      },
    });
    await db.loyaltyProgramVersion.create({
      data: {
        programId: program.id,
        version: 1,
        reward: { pl: "kawa" },
        stampsRequired: rules.stampsRequired ?? 6,
        earnMethod: rules.earnMethod ?? "PER_PURCHASE",
        amountPerStampMinor: rules.amountPerStampMinor ?? null,
        currency: "PLN",
        maxPerTransaction: rules.maxPerTransaction ?? null,
        maxPerDay: rules.maxPerDay ?? null,
        expiryMonths: rules.expiryMonths ?? null,
        requireReceipt: rules.requireReceipt ?? false,
      },
    });
    const store = openCardStore(venue.id);
    const token = randomBytes(32).toString("base64url");
    const card = (await store.createGuest(token, Date.now() + 60_000))!;
    return { venue, store, token, card };
  };

  const stamp = (
    store: Store,
    code: string,
    extra: Record<string, unknown> = {},
    actionId: string = randomUUID(),
  ) => store.act(code, actionId, { kind: "stamp", ...extra }, actor);

  it("creates a card the guest app can read back", async () => {
    const { store, token, card } = await venueWithCard();
    expect(card).toMatchObject({ stamps: 0, goal: 6, rewardAvailable: false });
    expect(card.code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(card.checkout).toMatch(/^pp_[\w-]{24}$/);
    expect(await store.guest(token)).toMatchObject({ code: card.code });
    expect(await store.guest("not-a-token")).toBeNull();
  });

  it("stamps once per action ID, by QR value or typed code", async () => {
    const { store, card } = await venueWithCard();
    const id = randomUUID();
    await stamp(store, card.checkout, {}, id);
    await stamp(store, card.checkout, {}, id);
    const result = await stamp(store, card.code.toLowerCase().replace(/(.{4})/, "$1 "));
    expect(result.card.balance.stamps).toBe(2);
  });

  it("accepts only one action from two tills that saw the same balance, without blocking a safe retry", async () => {
    const { store, card } = await venueWithCard();
    const ids = [randomUUID(), randomUUID()];
    const submit = (id: string) => store.act(card.checkout, id, { kind: "stamp" }, actor, null);
    const results = await Promise.allSettled(ids.map(submit));
    const winner = results.findIndex((r) => r.status === "fulfilled");
    expect(winner).toBeGreaterThanOrEqual(0);
    expect(results[1 - winner]).toMatchObject({
      status: "rejected",
      reason: { message: "card_changed" },
    });
    expect((await submit(ids[winner])).card.balance.stamps).toBe(1);
  });

  it("counts every stamp when tills stamp the same card at once", async () => {
    const { store, card } = await venueWithCard({ stampsRequired: 20 });
    await Promise.all(Array.from({ length: 5 }, () => stamp(store, card.checkout)));
    expect((await store.lookup(card.checkout)).balance.stamps).toBe(5);
  });

  it("turns a full card into a reward, gives it once, and carries over", async () => {
    const { store, card } = await venueWithCard({
      stampsRequired: 3,
      earnMethod: "PER_ITEM",
      maxPerTransaction: 5,
    });
    const full = await stamp(store, card.checkout, { items: 4 });
    expect(full.card.balance).toMatchObject({ stamps: 1, rewardsAvailable: 1 });
    const given = await store.act(card.checkout, randomUUID(), { kind: "redeem" }, actor);
    expect(given.card.balance).toMatchObject({ stamps: 1, rewardsAvailable: 0 });
    await expect(
      store.act(card.checkout, randomUUID(), { kind: "redeem" }, actor),
    ).rejects.toMatchObject({ message: "reward_unavailable" });
  });

  it("caps at the per-transaction and daily limits", async () => {
    const { store, card } = await venueWithCard({
      stampsRequired: 20,
      earnMethod: "PER_ITEM",
      maxPerTransaction: 3,
      maxPerDay: 4,
    });
    expect((await stamp(store, card.checkout, { items: 5 })).stampsAdded).toBe(3);
    const second = await stamp(store, card.checkout, { items: 3 });
    expect(second).toMatchObject({ stampsAdded: 1, limitedByDay: true });
    await expect(stamp(store, card.checkout, { items: 1 })).rejects.toMatchObject({
      message: "daily_limit_reached",
    });
  });

  it("stamps by amount, ignoring the remainder", async () => {
    const { store, card } = await venueWithCard({
      earnMethod: "PER_AMOUNT",
      amountPerStampMinor: 2000,
      stampsRequired: 10,
    });
    expect((await stamp(store, card.checkout, { amountMinor: 4500 })).stampsAdded).toBe(2);
    await expect(stamp(store, card.checkout, { amountMinor: 1500 })).rejects.toMatchObject({
      message: "amount_too_low",
    });
  });

  it("needs a receipt when the rules say so, and uses each one once", async () => {
    const { store, card } = await venueWithCard({ requireReceipt: true });
    await expect(stamp(store, card.checkout)).rejects.toMatchObject({
      message: "receipt_required",
    });
    const first = await stamp(store, card.checkout, { receipt: "FV/1/2026" });
    await expect(stamp(store, card.checkout, { receipt: "FV/1/2026" })).rejects.toMatchObject({
      message: "receipt_already_used",
    });
    // Undoing the stamp frees its receipt.
    const event = first.card.history[0];
    await store.act(
      card.checkout,
      randomUUID(),
      { kind: "reverse", eventId: event.id, reason: "wrong card" },
      actor,
    );
    expect((await stamp(store, card.checkout, { receipt: "FV/1/2026" })).stampsAdded).toBe(1);
  });

  it("undoes a stamp, but not one that already paid for a given reward", async () => {
    const { store, card } = await venueWithCard({ stampsRequired: 2 });
    const one = await stamp(store, card.checkout);
    await stamp(store, card.checkout);
    await store.act(card.checkout, randomUUID(), { kind: "redeem" }, actor);
    const target = one.card.history[0];
    await expect(
      store.act(
        card.checkout,
        randomUUID(),
        { kind: "reverse", eventId: target.id, reason: "test" },
        actor,
      ),
    ).rejects.toMatchObject({ message: "correction_not_possible" });

    const { store: other, card: fresh } = await venueWithCard();
    const wrong = await stamp(other, fresh.checkout);
    const undone = await other.act(
      fresh.checkout,
      randomUUID(),
      { kind: "reverse", eventId: wrong.card.history[0].id, reason: "test" },
      actor,
    );
    expect(undone.card.balance.stamps).toBe(0);
    expect(
      undone.card.history.find((event) => event.id === wrong.card.history[0].id)?.reversed,
    ).toBe(true);
    await expect(
      other.act(
        fresh.checkout,
        randomUUID(),
        { kind: "reverse", eventId: wrong.card.history[0].id, reason: "again" },
        actor,
      ),
    ).rejects.toMatchObject({ message: "event_already_reversed" });
  });

  it("only finds cards of its own venue", async () => {
    const { card } = await venueWithCard();
    const { store: elsewhere } = await venueWithCard();
    await expect(elsewhere.lookup(card.checkout)).rejects.toMatchObject({
      message: "card_not_found",
    });
  });

  it("keeps the rules a card joined under when the programme changes", async () => {
    const { venue, store, card } = await venueWithCard({ stampsRequired: 6 });
    const program = await db.loyaltyProgram.findUniqueOrThrow({ where: { venueId: venue.id } });
    await db.loyaltyProgramVersion.create({
      data: {
        programId: program.id,
        version: 2,
        reward: { pl: "kawa" },
        stampsRequired: 10,
        earnMethod: "PER_PURCHASE",
        currency: "PLN",
        requireReceipt: false,
      },
    });
    expect((await store.lookup(card.checkout)).balance.goal).toBe(6);
    const newcomer = await store.createGuest(
      randomBytes(32).toString("base64url"),
      Date.now() + 60_000,
    );
    expect(newcomer?.goal).toBe(10);
  });

  it("queues a Wallet update for registered passes when a card changes", async () => {
    const { store, card } = await venueWithCard();
    const type = "pass.test.papupay";
    const pass = await store.wallet.issue(type, "serial-1", card.checkout);
    expect(pass).toMatchObject({ serial: "serial-1", revision: "1" });
    expect(await store.wallet.register(type, "serial-1", "device-1", "push-token")).toBe(true);
    await stamp(store, card.checkout);
    const changed = await store.wallet.updated(type, "device-1", 1);
    expect(changed.map((row) => row.serial)).toEqual(["serial-1"]);
    const snapshot = await store.wallet.snapshot(type, "serial-1");
    expect(snapshot?.card?.stamps).toBe(1);
    const job = await store.wallet.claim(type, Date.now(), 60_000);
    expect(job).toMatchObject({ push_token: "push-token" });
    await store.wallet.settle(job!, "sent");
    expect(await store.wallet.claim(type, Date.now(), 60_000)).toBeNull();
  });

  it("restores a card on a new phone with a recovery link", async () => {
    const { store, card } = await venueWithCard();
    const entry = await store.wallet.restoreLink(card.checkout, Date.now(), Date.now() + 60_000);
    const session = randomBytes(32).toString("base64url");
    const restored = await store.wallet.recover(
      entry!.reference,
      entry!.version,
      (await import("node:crypto")).createHash("sha256").update(session).digest("hex"),
      Date.now() + 60_000,
    );
    expect(restored?.code).toBe(card.code);
    expect((await store.guest(session))?.code).toBe(card.code);
    await store.wallet.revoke(card.checkout);
    expect(
      await store.wallet.recover(
        entry!.reference,
        entry!.version,
        "x".repeat(64),
        Date.now() + 60_000,
      ),
    ).toBeNull();
  });

  it("rate-limits failed attempts per client", async () => {
    const { store } = await venueWithCard();
    const options = { limit: 2, windowMs: 60_000 };
    expect(await store.rateLimit("recovery", "1.2.3.4", false, options)).toBe(true);
    expect(await store.rateLimit("recovery", "1.2.3.4", false, options)).toBe(true);
    expect(await store.rateLimit("recovery", "1.2.3.4", false, options)).toBe(false);
    expect(await store.rateLimit("recovery", "5.6.7.8", false, options)).toBe(true);
  });
});
