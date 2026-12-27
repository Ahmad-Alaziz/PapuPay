CREATE TABLE "venue_billing" (
  "venue_id" UUID PRIMARY KEY REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "activated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "customer_id" TEXT UNIQUE,
  "subscription_id" TEXT UNIQUE,
  "status" TEXT,
  "interval" TEXT,
  "period_end" TIMESTAMPTZ(3),
  "cancel_at" TIMESTAMPTZ(3),
  "past_due_since" TIMESTAMPTZ(3),
  "checkout_session_id" TEXT UNIQUE,
  "checkout_attempt" UUID NOT NULL DEFAULT gen_random_uuid(),
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "billing_events" (
  "id" TEXT PRIMARY KEY,
  "venue_id" UUID NOT NULL REFERENCES "venue_billing"("venue_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "billing_events_venue_id_idx" ON "billing_events"("venue_id");
ALTER TABLE "venue_billing" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "billing_events" ENABLE ROW LEVEL SECURITY;

-- A single trial starts on first publication, including venues activated by an import.
CREATE FUNCTION papupay_start_venue_trial() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'LIVE' AND NEW.slug <> 'demo' THEN
    INSERT INTO "venue_billing" ("venue_id") VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "start_venue_trial" AFTER INSERT OR UPDATE OF "status" ON "venues"
FOR EACH ROW EXECUTE FUNCTION papupay_start_venue_trial();

-- Give venues already running before billing was introduced a fresh trial.
INSERT INTO "venue_billing" ("venue_id")
SELECT id FROM "venues" WHERE status = 'LIVE' AND slug <> 'demo' ON CONFLICT DO NOTHING;
