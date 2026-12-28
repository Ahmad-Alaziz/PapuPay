-- One-time values for the four imported Sweeto desserts. Prices are in grosz.
-- Energy is an estimate per serving. Subsequent dashboard edits, including
-- removing these values, are authoritative.
WITH approved(id, name, price_minor, kcal) AS (
    VALUES
        ('3a4b1c80-6427-410c-ad95-2a7192147e68', 'Matylda czekoladowa', 4100, 840),
        ('ea96cddf-c010-4039-b081-fbf198e30f72', 'San Sebastian z czekoladą', 3400, 630),
        ('5d669655-37a5-4624-ab02-7eedf9d3b848', 'Chrupiący bowl', 3500, 820),
        ('6ae299c0-c75f-4b8d-97fe-81d6357200f1', 'Królewska chmurka leśna', 3300, 590)
), original AS (
    SELECT s.venue_id, v.organization_id, s.menu_items
    FROM venue_settings s JOIN venues v ON v.id = s.venue_id
    WHERE v.slug = 'sweeto' AND jsonb_typeof(s.menu_items) = 'array'
    FOR UPDATE OF s
), revised AS (
    SELECT o.venue_id, o.organization_id,
        jsonb_agg(
            CASE WHEN a.id IS NULL THEN dish
            ELSE dish
                || CASE WHEN dish->>'priceMinor' IS NULL
                    THEN jsonb_build_object('priceMinor', a.price_minor, 'currency', 'PLN')
                    ELSE '{}'::jsonb END
                || CASE WHEN dish->>'kcal' IS NULL
                    THEN jsonb_build_object('kcal', a.kcal)
                    ELSE '{}'::jsonb END
            END ORDER BY pos
        ) AS menu_items
    FROM original o
    CROSS JOIN LATERAL jsonb_array_elements(o.menu_items) WITH ORDINALITY AS items(dish, pos)
    LEFT JOIN approved a ON a.id = dish->>'id' AND a.name = dish->>'name'
        AND coalesce(dish->>'currency', 'PLN') = 'PLN'
    GROUP BY o.venue_id, o.organization_id
), changed AS (
    UPDATE venue_settings s
    SET menu_items = r.menu_items, updated_at = now(), updated_by_id = NULL
    FROM revised r
    WHERE s.venue_id = r.venue_id AND s.menu_items IS DISTINCT FROM r.menu_items
    RETURNING s.venue_id, r.organization_id
)
INSERT INTO audit_logs (id, organization_id, action, target_type, target_id, metadata)
SELECT gen_random_uuid(), organization_id, 'venue.menu_updated', 'venue', venue_id::text,
       '{"source":"20261228032000_sweeto_menu_values","estimatedKcal":true}'::jsonb
FROM changed;
