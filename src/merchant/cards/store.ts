import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/merchant/db";
import {
  stampsForPurchase,
  type EarnMethod,
  type PublishedLoyaltyRules,
} from "@/merchant/loyalty-rules";
import { ApiError } from "@/guest-api/api-error";
import type {
  GuestStore,
  NotificationJob,
  RateLimitOptions,
  RecoveryEntry,
  WalletPassRow,
  WalletStore,
} from "@/guest-api/types";
import { cardBalance, stampExpiry, stampsToday, type BalanceEvent } from "./balance";

// One venue's loyalty cards, stamp history and Apple Wallet passes, in the
// dashboard's database. Two callers share it:
// - the guest API (src/guest-api/api.ts), for live dashboard venues: guest cards,
//   Wallet passes, card recovery and review clicks, through the same methods
//   its interface GuestStore describes (src/guest-api/types.ts);
// - the dashboard's Counter: looking up a card and stamping, giving rewards
//   and undoing, with the card's loyalty rules enforced here.
//
// It's SQL rather than Prisma calls because it locks the card row while it
// checks and writes, and because the Wallet code is the guest API's original,
// proven SQL, extended with venue_id. Each statement casts its parameters, as
// Prisma sends them untyped.

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

// Rows come back as plain objects; BIGINT columns become strings, as node-postgres
// returns them, which the Wallet code expects.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
interface Client {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number }>;
}
interface TransactionOptions {
  isolation?: "repeatable read";
  readOnly?: boolean;
}

interface Database extends Client {
  transaction<T>(work: (client: Client) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

const returnsRows = /^\s*(select|with)\b|\breturning\b/i;

const normalise = (row: Row): Row => {
  for (const key of Object.keys(row))
    if (typeof row[key] === "bigint") row[key] = row[key].toString();
  return row;
};

const sqlClient = (runner: Prisma.TransactionClient | typeof db): Client => {
  return {
    async query(sql, params = []) {
      if (returnsRows.test(sql)) {
        const rows = (await runner.$queryRawUnsafe<Row[]>(sql, ...params)).map(normalise);
        return { rows, rowCount: rows.length };
      }
      return { rows: [], rowCount: await runner.$executeRawUnsafe(sql, ...params) };
    },
  };
};

const database: Database = {
  ...sqlClient(db),
  transaction(work, options) {
    return db.$transaction((tx) => work(sqlClient(tx)), {
      isolationLevel: options?.isolation === "repeatable read" ? "RepeatableRead" : undefined,
      timeout: 15_000,
      maxWait: 10_000,
    });
  },
};

/** The first row, typed as the caller knows the query returns it. */
const first = async <T = Row>(client: Client, sql: string, params?: unknown[]) =>
  ((await client.query(sql, params)).rows[0] ?? null) as T | null;

// ——— Cards ———

interface CardRow {
  id: string;
  venue_id: string;
  code: string;
  checkout: string;
  created_at: Date;
  version: number;
  stamps_required: number;
  earn_method: EarnMethod;
  amount_per_stamp_minor: number | null;
  currency: string;
  max_per_transaction: number | null;
  max_per_day: number | null;
  expiry_months: number | null;
  require_receipt: boolean;
  reward: Record<string, string>;
  timezone: string;
}

export interface CardEvent extends BalanceEvent {
  items: number | null;
  amountMinor: number | null;
  receipt: string | null;
  reason: string | null;
  actorId: string | null;
  actorRole: string;
  actorName: string | null;
}

const cardColumns = `c.id, c.venue_id, c.code, c.checkout, c.created_at, v.version, v.stamps_required,
  v.earn_method::text AS earn_method, v.amount_per_stamp_minor, v.currency, v.max_per_transaction, v.max_per_day,
  v.expiry_months, v.require_receipt, v.reward, ve.timezone
  FROM loyalty_cards c JOIN loyalty_program_versions v ON v.id = c.version_id JOIN venues ve ON ve.id = c.venue_id`;

const cardEvents = async (client: Client, cardId: string): Promise<CardEvent[]> => {
  const { rows } = await client.query(
    `SELECT e.id, e.kind::text AS kind, e.stamps, e.items, e.amount_minor, e.receipt, e.reverses_id, e.reason,
       e.actor_id, e.actor_role, e.expires_at, e.created_at, u.email AS actor_email, u.name AS actor_name
     FROM loyalty_card_events e LEFT JOIN users u ON u.id = e.actor_id
     WHERE e.card_id = $1::uuid ORDER BY e.sequence`,
    [cardId],
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    stamps: row.stamps,
    items: row.items,
    amountMinor: row.amount_minor,
    receipt: row.receipt,
    reversesId: row.reverses_id,
    reason: row.reason,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    actorName: row.actor_name ?? row.actor_email ?? null,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }));
};

// The version joined by this card, even when the venue has since changed the offer.
const joinedRules = (card: CardRow): PublishedLoyaltyRules => ({
  version: card.version,
  stampsRequired: card.stamps_required,
  earnMethod: card.earn_method,
  amountPerStampMinor: card.amount_per_stamp_minor,
  currency: card.currency,
  maxPerTransaction: card.max_per_transaction,
  maxPerDay: card.max_per_day,
  expiryMonths: card.expiry_months,
  requireReceipt: card.require_receipt,
  reward: card.reward,
});

/**
 * The card as the guest apps and Wallet passes show it. The apps draw at most
 * a full card, and a full card means "reward ready" (the App Clip checks that
 * rewardAvailable === (stamps === goal)). So while a reward waits, the card
 * shows full; stamps beyond it appear once the reward is given. The Counter
 * sees the exact numbers (counterView).
 */
const publicCard = (card: CardRow, events: CardEvent[], now = new Date()) => {
  const balance = cardBalance(events, card.stamps_required, now);
  const last = events.at(-1)?.createdAt ?? card.created_at;
  const rewardReady = balance.rewardsAvailable > 0;
  return {
    code: card.code,
    checkout: card.checkout,
    stamps: rewardReady ? balance.goal : balance.stamps,
    goal: balance.goal,
    rewardAvailable: rewardReady,
    rewardsAvailable: balance.rewardsAvailable,
    visits: balance.visits,
    stampsEarned: balance.stampsEarned,
    rules: joinedRules(card),
    stampsExpireAt: balance.nextExpiry?.toISOString() ?? null,
    updatedAt: new Date(last).toISOString(),
  };
};

export type PublicCard = ReturnType<typeof publicCard>;

/** Everything the Counter needs about a card: balance, the rules it joined under and recent history. */
const counterView = (card: CardRow, events: CardEvent[], now = new Date()) => {
  const balance = cardBalance(events, card.stamps_required, now);
  const reversed = new Set(
    events.filter((event) => event.kind === "REVERSAL").map((event) => event.reversesId),
  );
  return {
    code: card.code,
    checkout: card.checkout,
    joinedAt: new Date(card.created_at).toISOString(),
    balance: { ...balance, nextExpiry: balance.nextExpiry?.toISOString() ?? null },
    stampsToday: stampsToday(events, now, card.timezone),
    rules: joinedRules(card),
    history: events
      .slice(-20)
      .reverse()
      .map((event) => ({
        id: event.id,
        kind: event.kind,
        stamps: event.stamps,
        items: event.items,
        amountMinor: event.amountMinor,
        receipt: event.receipt,
        reason: event.reason,
        actorName: event.actorName,
        createdAt: new Date(event.createdAt).toISOString(),
        reversed: reversed.has(event.id),
      })),
  };
};

export type CounterCard = ReturnType<typeof counterView>;

/** Who is acting at the Counter: the signed-in staff member and their role. */
export interface CounterActor {
  id: string;
  role: string;
}

export type CounterAction =
  | { kind: "stamp"; items?: number; amountMinor?: number; receipt?: string | null }
  | { kind: "redeem" }
  | { kind: "reverse"; eventId: string; reason: string };

export interface CounterResult {
  card: CounterCard;
  stampsAdded: number;
  limitedByDay: boolean;
}

export const openCardStore = (venueId: string) => {
  const readCard = async (client: Client, cardId: string) =>
    (await first(client, `SELECT ${cardColumns} WHERE c.id = $1::uuid`, [
      cardId,
    ])) as CardRow | null;

  /** A card at this venue by its QR value or its eight-character code. */
  const findCard = (client: Client, presented: string, lock = false) =>
    first(
      client,
      `SELECT id FROM loyalty_cards WHERE venue_id = $1::uuid AND (checkout = $2 OR code = $3)${lock ? " FOR NO KEY UPDATE" : ""}`,
      [venueId, presented, presented.replace(/[\s-]/g, "").toUpperCase()],
    );

  const cardForMember = async (client: Client, cardId: string) => {
    const card = await readCard(client, cardId);
    return card ? publicCard(card, await cardEvents(client, cardId)) : null;
  };

  const wallet = walletStore(database, venueId, cardForMember);

  return {
    wallet,

    // ——— Guest API ———

    async guest(token: string | null) {
      if (!token) return null;
      const session = await first(
        database,
        `SELECT s.card_id FROM loyalty_guest_sessions s JOIN loyalty_cards c ON c.id = s.card_id
         WHERE s.token_hash = $1 AND s.expires_at > $2::bigint AND c.venue_id = $3::uuid`,
        [digest(token), Date.now(), venueId],
      );
      return session ? cardForMember(database, session.card_id) : null;
    },

    /** A new card on the venue's current loyalty version. */
    createGuest(token: string, expiresAt: number, expectedVersion?: number) {
      return database.transaction(async (client) => {
        const version = await first(
          client,
          `SELECT v.id, v.version FROM loyalty_program_versions v JOIN loyalty_programs p ON p.id = v.program_id
           WHERE p.venue_id = $1::uuid ORDER BY v.version DESC LIMIT 1`,
          [venueId],
        );
        if (!version) throw new ApiError(409, "loyalty_unavailable");
        if (expectedVersion !== undefined && expectedVersion !== version.version)
          throw new ApiError(409, "loyalty_changed");
        const id = randomUUID();
        for (let attempt = 0; attempt < 4; attempt++) {
          const code = Array.from(randomBytes(8), (byte) => alphabet[byte % alphabet.length]).join(
            "",
          );
          const checkout = `pp_${randomBytes(18).toString("base64url")}`;
          const created = await client.query(
            `INSERT INTO loyalty_cards (id, venue_id, version_id, code, checkout) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5)
             ON CONFLICT DO NOTHING`,
            [id, venueId, version.id, code, checkout],
          );
          if (created.rowCount === 1) {
            await client.query(
              "INSERT INTO loyalty_guest_sessions (token_hash, card_id, expires_at) VALUES ($1, $2::uuid, $3::bigint)",
              [digest(token), id, expiresAt],
            );
            return cardForMember(client, id);
          }
        }
        throw new Error("Card code collision");
      });
    },

    submitFeedback: (message: string) =>
      database.query(
        "INSERT INTO venue_feedback (id, venue_id, message) VALUES ($1::uuid, $2::uuid, $3)",
        [randomUUID(), venueId, message],
      ),

    countReviewClick: () =>
      database.query(
        `INSERT INTO loyalty_review_clicks (venue_id, day, clicks) VALUES ($1::uuid, $2, 1)
         ON CONFLICT (venue_id, day) DO UPDATE SET clicks = loyalty_review_clicks.clicks + 1`,
        [venueId, new Date().toISOString().slice(0, 10)],
      ),

    rateLimit(
      scope: string,
      key: string,
      valid: boolean,
      {
        limit,
        windowMs,
        maxKeys = scope === "recovery" ? 4096 : 10_000,
        now = Date.now(),
      }: RateLimitOptions,
    ) {
      return database.transaction(async (client) => {
        // One bucket per venue and scope, shared by every server instance.
        // Selects a constant: Prisma can't read the lock function's void result.
        await client.query(
          "SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext($1), hashtext($2))",
          [venueId, scope],
        );
        await client.query(
          "DELETE FROM loyalty_rate_limits WHERE venue_id = $1::uuid AND scope = $2 AND expires_at <= $3::bigint",
          [venueId, scope, now],
        );
        const clientHash = digest(key);
        const attempt = await first(
          client,
          "SELECT attempts FROM loyalty_rate_limits WHERE venue_id = $1::uuid AND scope = $2 AND client_hash = $3",
          [venueId, scope, clientHash],
        );
        if (attempt && attempt.attempts >= limit) return false;
        if (
          !attempt &&
          (await first(
            client,
            "SELECT 1 FROM loyalty_rate_limits WHERE venue_id = $1::uuid AND scope = $2 LIMIT 1 OFFSET $3::int",
            [venueId, scope, maxKeys - 1],
          ))
        ) {
          return false;
        }
        if (valid) {
          if (attempt)
            await client.query(
              "DELETE FROM loyalty_rate_limits WHERE venue_id = $1::uuid AND scope = $2 AND client_hash = $3",
              [venueId, scope, clientHash],
            );
        } else {
          await client.query(
            `INSERT INTO loyalty_rate_limits (venue_id, scope, client_hash, attempts, expires_at) VALUES ($1::uuid, $2, $3, 1, $4::bigint)
             ON CONFLICT (venue_id, scope, client_hash) DO UPDATE SET attempts = loyalty_rate_limits.attempts + 1`,
            [venueId, scope, clientHash, now + windowMs],
          );
        }
        return true;
      });
    },

    // ——— Counter ———

    /** A card by what the counter scanned or typed. */
    lookup(presented: string) {
      return database.transaction(
        async (client) => {
          const found = await findCard(client, presented);
          if (!found) throw new ApiError(404, "card_not_found");
          const card = (await readCard(client, found.id))!;
          return counterView(card, await cardEvents(client, card.id));
        },
        { isolation: "repeatable read", readOnly: true },
      );
    },

    /**
     * Stamps, gives a reward or undoes an event, following the rules the card
     * joined under. `actionId` comes from the counter when the action starts:
     * repeating it (a retry, a double tap) returns the first result.
     */
    act(
      presented: string,
      actionId: string,
      action: CounterAction,
      actor: CounterActor,
      expectedEventId?: string | null,
    ): Promise<CounterResult> {
      return database.transaction(async (client) => {
        // Lock the card, then read: a second till waits and sees this one's stamp.
        const found = await findCard(client, presented, true);
        if (!found) throw new ApiError(404, "card_not_found");
        const card = (await readCard(client, found.id))!;
        const view = async (stampsAdded: number, limitedByDay: boolean) => ({
          card: counterView(card, await cardEvents(client, card.id)),
          stampsAdded,
          limitedByDay,
        });

        const repeated = await first(
          client,
          "SELECT card_id, kind::text AS kind, stamps FROM loyalty_card_events WHERE venue_id = $1::uuid AND action_id = $2",
          [venueId, actionId],
        );
        if (repeated) {
          if (
            repeated.card_id !== card.id ||
            repeated.kind.toLowerCase() !== (action.kind === "reverse" ? "reversal" : action.kind)
          ) {
            throw new ApiError(409, "action_conflict");
          }
          return view(repeated.stamps, false);
        }

        const now = new Date();
        const events = await cardEvents(client, card.id);
        // Two tills can scan the same balance before either cashier confirms.
        // Test the scanned revision under the card lock, after handling retries.
        if (expectedEventId !== undefined && (events.at(-1)?.id ?? null) !== expectedEventId)
          throw new ApiError(409, "card_changed");
        const balance = cardBalance(events, card.stamps_required, now);
        let insert: {
          kind: "STAMP" | "REDEEM" | "REVERSAL";
          stamps: number;
          items?: number | null;
          amountMinor?: number | null;
          receipt?: string | null;
          reversesId?: string | null;
          reason?: string | null;
          expiresAt?: Date | null;
        };
        let limitedByDay = false;

        if (action.kind === "stamp") {
          const rules = {
            earnMethod: card.earn_method,
            amountPerStampMinor: card.amount_per_stamp_minor,
            maxPerTransaction: card.max_per_transaction,
          };
          let stamps = stampsForPurchase(rules, {
            items: action.items,
            amountMinor: action.amountMinor,
          });
          if (stamps < 1)
            throw new ApiError(
              422,
              card.earn_method === "PER_AMOUNT" ? "amount_too_low" : "nothing_to_stamp",
            );
          if (card.max_per_day !== null) {
            const left = card.max_per_day - stampsToday(events, now, card.timezone);
            if (left < 1) throw new ApiError(409, "daily_limit_reached");
            if (stamps > left) {
              stamps = left;
              limitedByDay = true;
            }
          }
          const receipt = action.receipt?.trim() || null;
          if (card.require_receipt && !receipt) throw new ApiError(422, "receipt_required");
          if (
            receipt &&
            (await first(
              client,
              "SELECT 1 FROM loyalty_receipts WHERE venue_id = $1::uuid AND receipt = $2",
              [venueId, receipt],
            ))
          ) {
            throw new ApiError(409, "receipt_already_used");
          }
          insert = {
            kind: "STAMP",
            stamps,
            items: card.earn_method === "PER_ITEM" ? (action.items ?? null) : null,
            amountMinor: card.earn_method === "PER_AMOUNT" ? (action.amountMinor ?? null) : null,
            receipt,
            expiresAt: stampExpiry(now, card.expiry_months),
          };
        } else if (action.kind === "redeem") {
          if (balance.rewardsAvailable < 1) throw new ApiError(409, "reward_unavailable");
          insert = { kind: "REDEEM", stamps: 0 };
        } else {
          const target = events.find((event) => event.id === action.eventId);
          if (!target || target.kind === "REVERSAL") throw new ApiError(404, "event_not_found");
          if (events.some((event) => event.reversesId === target.id))
            throw new ApiError(409, "event_already_reversed");
          // Undoing a stamp that paid for a reward already given would leave the card owing.
          if (!cardBalance(events, card.stamps_required, now, target.id).consistent)
            throw new ApiError(409, "correction_not_possible");
          insert = { kind: "REVERSAL", stamps: 0, reversesId: target.id, reason: action.reason };
        }

        const id = randomUUID();
        const created = await client.query(
          `INSERT INTO loyalty_card_events (id, venue_id, card_id, action_id, kind, stamps, items, amount_minor, receipt,
             reverses_id, reason, actor_id, actor_role, expires_at, created_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::"CardEventKind", $6::int, $7::int, $8::int, $9, $10::uuid, $11,
             $12::uuid, $13, $14::timestamptz, $15::timestamptz)
           ON CONFLICT (venue_id, action_id) DO NOTHING`,
          [
            id,
            venueId,
            card.id,
            actionId,
            insert.kind,
            insert.stamps,
            insert.items ?? null,
            insert.amountMinor ?? null,
            insert.receipt ?? null,
            insert.reversesId ?? null,
            insert.reason ?? null,
            actor.id,
            actor.role,
            insert.expiresAt ?? null,
            now,
          ],
        );
        // The same action ID can race in from another till for another card.
        if (created.rowCount === 0) throw new ApiError(409, "action_conflict");

        if (insert.kind === "REVERSAL")
          await client.query("DELETE FROM loyalty_receipts WHERE event_id = $1::uuid", [
            insert.reversesId,
          ]);
        if (insert.receipt) {
          const claimed = await client.query(
            "INSERT INTO loyalty_receipts (venue_id, receipt, event_id) VALUES ($1::uuid, $2, $3::uuid) ON CONFLICT DO NOTHING",
            [venueId, insert.receipt, id],
          );
          if (claimed.rowCount === 0) throw new ApiError(409, "receipt_already_used");
        }
        return view(insert.stamps, limitedByDay);
      });
    },
  };
};

export type CardStore = ReturnType<typeof openCardStore>;

// The guest API uses the store through this interface; keep them in step.
openCardStore satisfies (venueId: string) => GuestStore;

// ——— Apple Wallet ———
// The guest API's original Wallet store SQL, with every
// table scoped to the venue. Each venue has its own Wallet web service URL, so
// its passes, devices and revision counter stay separate, as they were in the
// per-venue schemas.

const walletStore = (
  database: Database,
  venueId: string,
  cardForMember: (client: Client, cardId: string) => Promise<PublicCard | null>,
): WalletStore => {
  const hashDevice = (device: string) => createHash("sha256").update(device).digest("hex");
  const pass = (client: Client, type: string, serial: string) =>
    first<WalletPassRow>(
      client,
      "SELECT * FROM wallet_passes WHERE venue_id = $1::uuid AND pass_type = $2 AND serial = $3",
      [venueId, type, serial],
    );
  const advance = async (client: Client) =>
    (await first(
      client,
      `INSERT INTO wallet_revisions (venue_id, revision) VALUES ($1::uuid, 1)
         ON CONFLICT (venue_id) DO UPDATE SET revision = wallet_revisions.revision + 1 RETURNING revision`,
      [venueId],
    ))!.revision as string;
  // Card changes and Wallet changes take the card's lock first, so a pass is
  // issued or registered on one side of a concurrent stamp or recovery.
  const memberForCheckout = (client: Client, checkout: string) =>
    first(
      client,
      "SELECT id FROM loyalty_cards WHERE venue_id = $1::uuid AND checkout = $2 FOR NO KEY UPDATE",
      [venueId, checkout],
    );
  const lockPassMember = (client: Client, type: string, serial: string) =>
    first(
      client,
      `SELECT c.id FROM wallet_passes p JOIN loyalty_cards c ON c.id = p.card_id
       WHERE p.venue_id = $1::uuid AND p.pass_type = $2 AND p.serial = $3 FOR NO KEY UPDATE OF c`,
      [venueId, type, serial],
    );

  // Signed recovery links hash numeric expiry and version values.
  const recoveryEntry = (row: Row | null): RecoveryEntry | null =>
    row
      ? ({
          ...row,
          expires_at: Number(row.expires_at),
          version: Number(row.version),
        } as RecoveryEntry)
      : null;

  const currentRecovery = async (client: Client, id: string, now: number, expiresAt: number) => {
    const prior = await first(client, "SELECT * FROM wallet_recovery WHERE card_id = $1::uuid", [
      id,
    ]);
    if (prior && Number(prior.expires_at) > now) return recoveryEntry(prior);
    if (prior) {
      return recoveryEntry(
        await first(
          client,
          "UPDATE wallet_recovery SET expires_at = $1::bigint, version = version + 1 WHERE card_id = $2::uuid RETURNING *",
          [expiresAt, id],
        ),
      );
    }
    return recoveryEntry(
      await first(
        client,
        "INSERT INTO wallet_recovery (card_id, venue_id, reference, expires_at) VALUES ($1::uuid, $2::uuid, $3, $4::bigint) RETURNING *",
        [id, venueId, randomBytes(24).toString("base64url"), expiresAt],
      ),
    );
  };

  return {
    pass: (type: string, serial: string) => pass(database, type, serial),
    card: (entry) => cardForMember(database, entry.card_id),
    snapshot(type: string, serial: string) {
      return database.transaction(
        async (client) => {
          const entry = await pass(client, type, serial);
          return entry ? { entry, card: await cardForMember(client, entry.card_id) } : null;
        },
        { isolation: "repeatable read", readOnly: true },
      );
    },
    issue(
      type: string,
      serial: string,
      checkout: string,
      { recoveryWindow }: { recoveryWindow?: { now: number; expiresAt: number } } = {},
    ) {
      return database.transaction(async (client) => {
        const { id } = (await memberForCheckout(client, checkout))!;
        const entry = await pass(client, type, serial);
        if (entry) return entry;
        const recovery =
          recoveryWindow &&
          (await currentRecovery(client, id, recoveryWindow.now, recoveryWindow.expiresAt));
        const revision = await advance(client);
        return first<WalletPassRow>(
          client,
          `INSERT INTO wallet_passes (venue_id, pass_type, serial, card_id, auth_token, revision, updated_at, issued_revision, recovery_version)
           VALUES ($1::uuid, $2, $3, $4::uuid, $5, $6::bigint, $7, $6::bigint, $8::bigint) RETURNING *`,
          [
            venueId,
            type,
            serial,
            id,
            randomBytes(32).toString("base64url"),
            revision,
            new Date().toISOString(),
            recovery?.version ?? null,
          ],
        );
      });
    },
    register(type: string, serial: string, device: string, token: string) {
      return database.transaction(async (client) => {
        await lockPassMember(client, type, serial);
        const current = (await pass(client, type, serial))!;
        const revision =
          BigInt(current.revision) > BigInt(current.issued_revision) ? await advance(client) : null;
        const key = hashDevice(device);
        await client.query(
          `INSERT INTO wallet_devices (venue_id, pass_type, device_hash, push_token) VALUES ($1::uuid, $2, $3, $4)
           ON CONFLICT (venue_id, pass_type, device_hash) DO UPDATE SET
             push_token = excluded.push_token, registration = wallet_devices.registration + 1`,
          [venueId, type, key, token],
        );
        const { rowCount } = await client.query(
          `INSERT INTO wallet_registrations (venue_id, pass_type, device_hash, serial) VALUES ($1::uuid, $2, $3, $4)
           ON CONFLICT DO NOTHING`,
          [venueId, type, key, serial],
        );
        if (rowCount === 1 && revision !== null) {
          // A device may already have seen a newer tag from another pass of this type.
          await client.query(
            "UPDATE wallet_passes SET revision = $4::bigint WHERE venue_id = $1::uuid AND pass_type = $2 AND serial = $3",
            [venueId, type, serial, revision],
          );
          await client.query(
            `INSERT INTO wallet_notifications (venue_id, pass_type, device_hash, revision) VALUES ($1::uuid, $2, $3, $4::bigint)
             ON CONFLICT (venue_id, pass_type, device_hash) DO UPDATE SET revision = excluded.revision, due_at = 0, attempts = 0`,
            [venueId, type, key, revision],
          );
        }
        return rowCount === 1;
      });
    },
    unregister(type: string, serial: string, device: string) {
      return database.transaction(async (client) => {
        await lockPassMember(client, type, serial);
        const key = [venueId, type, hashDevice(device)];
        await client.query(
          "SELECT 1 FROM wallet_devices WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3 FOR UPDATE",
          key,
        );
        await client.query(
          "DELETE FROM wallet_registrations WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3 AND serial = $4",
          [...key, serial],
        );
        await client.query(
          `DELETE FROM wallet_devices WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3
             AND NOT EXISTS (SELECT 1 FROM wallet_registrations r WHERE r.venue_id = $1::uuid AND r.pass_type = $2 AND r.device_hash = $3)`,
          key,
        );
      });
    },
    async updated(type: string, device: string, since: string | number) {
      const { rows } = await database.query(
        `SELECT p.serial, p.revision FROM wallet_passes p
         JOIN wallet_registrations r ON r.venue_id = p.venue_id AND r.pass_type = p.pass_type AND r.serial = p.serial
         WHERE p.venue_id = $1::uuid AND r.pass_type = $2 AND r.device_hash = $3 AND p.revision > $4::bigint
         ORDER BY p.revision, p.serial`,
        [venueId, type, hashDevice(device), since],
      );
      return rows as { serial: string; revision: string }[];
    },
    async claim(type: string, now: number, duration: number) {
      return first<NotificationJob>(
        database,
        `WITH next_job AS (
           SELECT n.venue_id, n.pass_type, n.device_hash, d.push_token, d.registration
           FROM wallet_notifications n
           JOIN wallet_devices d ON d.venue_id = n.venue_id AND d.pass_type = n.pass_type AND d.device_hash = n.device_hash
           WHERE n.venue_id = $1::uuid AND n.pass_type = $2 AND n.due_at <= $3::bigint AND n.leased_until <= $3::bigint
           ORDER BY n.due_at, n.revision, n.device_hash LIMIT 1 FOR UPDATE OF n SKIP LOCKED
         )
         UPDATE wallet_notifications n SET lease_id = $4, leased_until = $5::bigint
         FROM next_job j WHERE n.venue_id = j.venue_id AND n.pass_type = j.pass_type AND n.device_hash = j.device_hash
         RETURNING n.*, j.push_token, j.registration`,
        [venueId, type, now, randomUUID(), now + duration],
      );
    },
    settle(job, result, dueAt) {
      return database.transaction(async (client) => {
        const key = [venueId, job.pass_type, job.device_hash, job.lease_id];
        const device = await first(
          client,
          "SELECT push_token, registration FROM wallet_devices WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3 FOR UPDATE",
          key.slice(0, 3),
        );
        if (device?.push_token === job.push_token) {
          const ownsCurrent =
            "venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3 AND lease_id = $4 AND revision = $5::bigint";
          if (result === "sent") {
            await client.query(`DELETE FROM wallet_notifications WHERE ${ownsCurrent}`, [
              ...key,
              job.revision,
            ]);
          } else if (result === "retry") {
            await client.query(
              `UPDATE wallet_notifications SET due_at = $6::bigint, attempts = attempts + 1, lease_id = NULL, leased_until = 0 WHERE ${ownsCurrent}`,
              [...key, job.revision, dueAt],
            );
          } else if (
            result === "unregistered" &&
            String(device.registration) === String(job.registration)
          ) {
            await client.query(
              `DELETE FROM wallet_devices WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3
                 AND EXISTS (SELECT 1 FROM wallet_notifications n WHERE n.venue_id = $1::uuid AND n.pass_type = $2 AND n.device_hash = $3 AND n.lease_id = $4)`,
              key,
            );
          }
        }
        await client.query(
          "UPDATE wallet_notifications SET lease_id = NULL, leased_until = 0 WHERE venue_id = $1::uuid AND pass_type = $2 AND device_hash = $3 AND lease_id = $4",
          key,
        );
      });
    },
    async restore(reference: string) {
      return recoveryEntry(
        await first(
          database,
          "SELECT * FROM wallet_recovery WHERE venue_id = $1::uuid AND reference = $2",
          [venueId, reference],
        ),
      );
    },
    async restoreBound(cardId: string, version: number | string) {
      return recoveryEntry(
        await first(
          database,
          "SELECT * FROM wallet_recovery WHERE venue_id = $1::uuid AND card_id = $2::uuid AND version = $3::bigint",
          [venueId, cardId, version],
        ),
      );
    },
    restoreLink(checkout: string, now: number, expiresAt: number) {
      return database.transaction(async (client) => {
        const { id } = (await memberForCheckout(client, checkout))!;
        return currentRecovery(client, id, now, expiresAt);
      });
    },
    recover(
      reference: string,
      version: number | string,
      sessionHash: string,
      expiresAt: number,
      now = Date.now(),
    ) {
      return database.transaction(async (client) => {
        const entry = await first(
          client,
          "SELECT card_id FROM wallet_recovery WHERE venue_id = $1::uuid AND reference = $2 AND version = $3::bigint AND expires_at > $4::bigint FOR SHARE",
          [venueId, reference, version, now],
        );
        if (!entry) return null;
        await client.query(
          "INSERT INTO loyalty_guest_sessions (token_hash, card_id, expires_at) VALUES ($1, $2::uuid, $3::bigint)",
          [sessionHash, entry.card_id, expiresAt],
        );
        return cardForMember(client, entry.card_id);
      });
    },
    revoke(checkout: string) {
      return database.transaction(async (client) => {
        const { id } = (await memberForCheckout(client, checkout))!;
        await client.query(
          "UPDATE wallet_recovery SET version = version + 1 WHERE card_id = $1::uuid",
          [id],
        );
      });
    },
  };
};
