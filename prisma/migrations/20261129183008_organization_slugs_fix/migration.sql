-- The previous migration padded names with rpad(…, 3), which also truncates
-- longer names to 3 characters. Recompute every slug from the name; no
-- dashboard addresses had been shared yet.
UPDATE "organizations" o
SET "slug" = s.slug
FROM (
  SELECT id,
    CASE WHEN row_number() OVER (PARTITION BY base ORDER BY created_at) = 1 THEN base
         ELSE left(base, 27) || '-' || substr(id::text, 1, 4) END AS slug
  FROM (
    SELECT id, created_at,
      CASE WHEN length(cleaned) >= 3 THEN cleaned ELSE cleaned || repeat('x', 3 - length(cleaned)) END AS base
    FROM (
      SELECT id, created_at,
        trim(both '-' FROM left(trim(both '-' FROM regexp_replace(
          lower(translate(name, 'ĄĆĘŁŃÓŚŹŻąćęłńóśźżÉÈÁÀÍÚÜÖÄéèáàíúüöä', 'ACELNOSZZacelnoszzEEAAIUUOAeeaaiuuoa')),
          '[^a-z0-9]+', '-', 'g')), 32)) AS cleaned
      FROM "organizations"
    ) raw
  ) named
) s
WHERE o.id = s.id;
