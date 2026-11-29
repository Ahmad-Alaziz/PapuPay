-- Organisations get a web name for dashboard addresses: /dashboard/<slug>/…
ALTER TABLE "organizations" ADD COLUMN "slug" TEXT;

-- Fill existing ones from their names: Polish letters to ASCII, everything else
-- to hyphens, 3–32 characters, with a short suffix if two names collide.
UPDATE "organizations" o
SET "slug" = s.slug
FROM (
  SELECT id,
    CASE WHEN row_number() OVER (PARTITION BY base ORDER BY created_at) = 1 THEN base
         ELSE left(base, 27) || '-' || substr(id::text, 1, 4) END AS slug
  FROM (
    SELECT id, created_at,
      rpad(left(trim(both '-' FROM regexp_replace(
        lower(translate(name, 'ĄĆĘŁŃÓŚŹŻąćęłńóśźżÉÈÁÀÍÚÜÖÄéèáàíúüöä', 'ACELNOSZZacelnoszzEEAAIUUOAeeaaiuuoa')),
        '[^a-z0-9]+', '-', 'g')), 32), 3, 'x') AS base
    FROM "organizations"
  ) named
) s
WHERE o.id = s.id;

ALTER TABLE "organizations" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
