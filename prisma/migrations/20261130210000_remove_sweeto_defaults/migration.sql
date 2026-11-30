-- Guest branding comes only from each venue's dashboard settings. Preserve the
-- existing neutral palette while removing the former demo-specific name.
UPDATE "venue_settings"
SET "theme_preset" = 'default'
WHERE "theme_preset" = 'sweeto';

ALTER TABLE "venue_settings"
ALTER COLUMN "theme_preset" SET DEFAULT 'default';
