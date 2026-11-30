-- Guest activity: loyalty cards, their stamp history, and Apple Wallet passes.
-- Written by src/merchant/cards/store.ts for the guest API and the Counter.

-- CreateEnum
CREATE TYPE "CardEventKind" AS ENUM ('STAMP', 'REDEEM', 'REVERSAL');

-- CreateTable
CREATE TABLE "loyalty_cards" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "checkout" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loyalty_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_guest_sessions" (
    "token_hash" TEXT NOT NULL,
    "card_id" UUID NOT NULL,
    "expires_at" BIGINT NOT NULL,

    CONSTRAINT "loyalty_guest_sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "loyalty_card_events" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "action_id" TEXT NOT NULL,
    "kind" "CardEventKind" NOT NULL,
    "stamps" INTEGER NOT NULL DEFAULT 0,
    "items" INTEGER,
    "amount_minor" INTEGER,
    "receipt" TEXT,
    "reverses_id" UUID,
    "reason" TEXT,
    "actor_id" UUID,
    "actor_role" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sequence" BIGSERIAL NOT NULL,

    CONSTRAINT "loyalty_card_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_receipts" (
    "venue_id" UUID NOT NULL,
    "receipt" TEXT NOT NULL,
    "event_id" UUID NOT NULL,

    CONSTRAINT "loyalty_receipts_pkey" PRIMARY KEY ("venue_id","receipt")
);

-- CreateTable
CREATE TABLE "loyalty_review_clicks" (
    "venue_id" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "clicks" BIGINT NOT NULL,

    CONSTRAINT "loyalty_review_clicks_pkey" PRIMARY KEY ("venue_id","day")
);

-- CreateTable
CREATE TABLE "loyalty_rate_limits" (
    "venue_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "client_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,
    "expires_at" BIGINT NOT NULL,

    CONSTRAINT "loyalty_rate_limits_pkey" PRIMARY KEY ("venue_id","scope","client_hash")
);

-- CreateTable
CREATE TABLE "wallet_revisions" (
    "venue_id" UUID NOT NULL,
    "revision" BIGINT NOT NULL,

    CONSTRAINT "wallet_revisions_pkey" PRIMARY KEY ("venue_id")
);

-- CreateTable
CREATE TABLE "wallet_passes" (
    "venue_id" UUID NOT NULL,
    "pass_type" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "card_id" UUID NOT NULL,
    "auth_token" TEXT NOT NULL,
    "revision" BIGINT NOT NULL,
    "updated_at" TEXT NOT NULL,
    "issued_revision" BIGINT NOT NULL,
    "recovery_version" BIGINT,

    CONSTRAINT "wallet_passes_pkey" PRIMARY KEY ("venue_id","pass_type","serial")
);

-- CreateTable
CREATE TABLE "wallet_devices" (
    "venue_id" UUID NOT NULL,
    "pass_type" TEXT NOT NULL,
    "device_hash" TEXT NOT NULL,
    "push_token" TEXT NOT NULL,
    "registration" BIGINT NOT NULL DEFAULT 1,

    CONSTRAINT "wallet_devices_pkey" PRIMARY KEY ("venue_id","pass_type","device_hash")
);

-- CreateTable
CREATE TABLE "wallet_registrations" (
    "venue_id" UUID NOT NULL,
    "pass_type" TEXT NOT NULL,
    "device_hash" TEXT NOT NULL,
    "serial" TEXT NOT NULL,

    CONSTRAINT "wallet_registrations_pkey" PRIMARY KEY ("venue_id","pass_type","device_hash","serial")
);

-- CreateTable
CREATE TABLE "wallet_notifications" (
    "venue_id" UUID NOT NULL,
    "pass_type" TEXT NOT NULL,
    "device_hash" TEXT NOT NULL,
    "revision" BIGINT NOT NULL,
    "due_at" BIGINT NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lease_id" TEXT,
    "leased_until" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "wallet_notifications_pkey" PRIMARY KEY ("venue_id","pass_type","device_hash")
);

-- CreateTable
CREATE TABLE "wallet_recovery" (
    "card_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "expires_at" BIGINT NOT NULL,
    "version" BIGINT NOT NULL DEFAULT 1,

    CONSTRAINT "wallet_recovery_pkey" PRIMARY KEY ("card_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_cards_checkout_key" ON "loyalty_cards"("checkout");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_cards_venue_id_code_key" ON "loyalty_cards"("venue_id", "code");

-- CreateIndex
CREATE INDEX "loyalty_guest_sessions_card_id_idx" ON "loyalty_guest_sessions"("card_id");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_card_events_reverses_id_key" ON "loyalty_card_events"("reverses_id");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_card_events_sequence_key" ON "loyalty_card_events"("sequence");

-- CreateIndex
CREATE INDEX "loyalty_card_events_card_id_sequence_idx" ON "loyalty_card_events"("card_id", "sequence" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_card_events_venue_id_action_id_key" ON "loyalty_card_events"("venue_id", "action_id");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_receipts_event_id_key" ON "loyalty_receipts"("event_id");

-- CreateIndex
CREATE INDEX "loyalty_rate_limits_venue_id_scope_expires_at_idx" ON "loyalty_rate_limits"("venue_id", "scope", "expires_at");

-- CreateIndex
CREATE INDEX "wallet_passes_card_id_idx" ON "wallet_passes"("card_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_passes_venue_id_pass_type_card_id_key" ON "wallet_passes"("venue_id", "pass_type", "card_id");

-- CreateIndex
CREATE INDEX "wallet_registrations_venue_id_pass_type_serial_idx" ON "wallet_registrations"("venue_id", "pass_type", "serial");

-- CreateIndex
CREATE INDEX "wallet_notifications_venue_id_pass_type_due_at_idx" ON "wallet_notifications"("venue_id", "pass_type", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_recovery_reference_key" ON "wallet_recovery"("reference");

-- AddForeignKey
ALTER TABLE "loyalty_cards" ADD CONSTRAINT "loyalty_cards_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_cards" ADD CONSTRAINT "loyalty_cards_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "loyalty_program_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_guest_sessions" ADD CONSTRAINT "loyalty_guest_sessions_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "loyalty_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_card_events" ADD CONSTRAINT "loyalty_card_events_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_card_events" ADD CONSTRAINT "loyalty_card_events_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "loyalty_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_card_events" ADD CONSTRAINT "loyalty_card_events_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "loyalty_card_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_card_events" ADD CONSTRAINT "loyalty_card_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_receipts" ADD CONSTRAINT "loyalty_receipts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "loyalty_card_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_passes" ADD CONSTRAINT "wallet_passes_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "loyalty_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_registrations" ADD CONSTRAINT "wallet_registrations_venue_id_pass_type_device_hash_fkey" FOREIGN KEY ("venue_id", "pass_type", "device_hash") REFERENCES "wallet_devices"("venue_id", "pass_type", "device_hash") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_registrations" ADD CONSTRAINT "wallet_registrations_venue_id_pass_type_serial_fkey" FOREIGN KEY ("venue_id", "pass_type", "serial") REFERENCES "wallet_passes"("venue_id", "pass_type", "serial") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_notifications" ADD CONSTRAINT "wallet_notifications_venue_id_pass_type_device_hash_fkey" FOREIGN KEY ("venue_id", "pass_type", "device_hash") REFERENCES "wallet_devices"("venue_id", "pass_type", "device_hash") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_recovery" ADD CONSTRAINT "wallet_recovery_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "loyalty_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Like every table here: only the server (table owner) reads and writes.
ALTER TABLE "loyalty_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_guest_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_card_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_review_clicks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_rate_limits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_passes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_registrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_recovery" ENABLE ROW LEVEL SECURITY;

-- The stamp history is append-only: corrections are REVERSAL events.
CREATE FUNCTION loyalty_card_events_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Loyalty card events are append-only; add a REVERSAL instead.';
END;
$$;
CREATE TRIGGER loyalty_card_events_append_only BEFORE UPDATE ON "loyalty_card_events"
  FOR EACH ROW EXECUTE FUNCTION loyalty_card_events_append_only();

-- A card change (a new event, or a restored card) bumps the venue's Wallet
-- revision, marks the card's passes updated and queues a push to every device
-- holding them. Same logic as the guest API's original wallet tables.
CREATE FUNCTION wallet_card_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  next_revision BIGINT;
  changed_at TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM wallet_passes WHERE card_id = NEW.card_id) THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'loyalty_card_events' THEN
    changed_at := to_char(NEW.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  ELSE
    changed_at := to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  END IF;

  INSERT INTO wallet_revisions (venue_id, revision) VALUES (NEW.venue_id, 1)
    ON CONFLICT (venue_id) DO UPDATE SET revision = wallet_revisions.revision + 1
    RETURNING revision INTO next_revision;
  UPDATE wallet_passes SET revision = next_revision, updated_at = changed_at WHERE card_id = NEW.card_id;
  INSERT INTO wallet_notifications (venue_id, pass_type, device_hash, revision)
    SELECT r.venue_id, r.pass_type, r.device_hash, next_revision FROM wallet_registrations r
    JOIN wallet_passes p ON p.venue_id = r.venue_id AND p.pass_type = r.pass_type AND p.serial = r.serial
    WHERE p.card_id = NEW.card_id
    ON CONFLICT (venue_id, pass_type, device_hash) DO UPDATE SET revision = excluded.revision, due_at = 0, attempts = 0;
  RETURN NEW;
END;
$$;

CREATE TRIGGER wallet_card_event_change AFTER INSERT ON "loyalty_card_events"
  FOR EACH ROW EXECUTE FUNCTION wallet_card_changed();
CREATE TRIGGER wallet_recovery_change AFTER UPDATE OF version ON "wallet_recovery"
  FOR EACH ROW WHEN (OLD.version IS DISTINCT FROM NEW.version) EXECUTE FUNCTION wallet_card_changed();
