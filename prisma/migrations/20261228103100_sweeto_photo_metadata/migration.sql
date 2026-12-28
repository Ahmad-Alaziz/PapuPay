-- These three built-in WebPs were replaced in place. Keep their upload
-- metadata accurate without changing any dish or merchant-uploaded asset.
UPDATE assets a
SET byte_size = photo.bytes, width = photo.width, height = photo.height
FROM venues v, (VALUES
    ('/assets/sweeto/matylda.webp', 116858, 813, 1033),
    ('/assets/sweeto/san-sebastian.webp', 105178, 950, 1248),
    ('/assets/sweeto/crunch-bowl.webp', 158314, 902, 1206)
) AS photo(path, bytes, width, height)
WHERE v.id = a.venue_id AND v.slug = 'sweeto' AND a.kind = 'MENU_IMAGE'
    AND a.storage_path = photo.path AND a.content_type = 'image/webp';
