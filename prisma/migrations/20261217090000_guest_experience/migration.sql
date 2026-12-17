ALTER TYPE "AssetKind" ADD VALUE 'MENU_IMAGE';
ALTER TABLE "venue_settings"
  ADD COLUMN "guest_features" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "menu_items" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "banner_mode" TEXT NOT NULL DEFAULT 'full' CHECK ("banner_mode" IN ('cutout', 'full')),
  ADD COLUMN "wifi_url" TEXT;

CREATE TABLE "venue_feedback" (
  "id" UUID PRIMARY KEY,
  "venue_id" UUID NOT NULL REFERENCES "venues"("id") ON DELETE CASCADE,
  "message" TEXT NOT NULL CHECK (char_length(btrim("message")) BETWEEN 1 AND 1000),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "venue_feedback_venue_id_created_at_id_idx" ON "venue_feedback" ("venue_id", "created_at", "id");
ALTER TABLE "venue_feedback" ENABLE ROW LEVEL SECURITY;
