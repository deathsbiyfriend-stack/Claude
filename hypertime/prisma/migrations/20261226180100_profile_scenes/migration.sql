-- Animated scenes for profiles. Separate from the last migration because Postgres will not use a new
-- enum value in the transaction that adds it.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design") VALUES
  (gen_random_uuid(), 'scene-rain', 'Gotham rain', 'Hard rain, and lightning a long way off.', 'COSMETIC', 'SCENE', 150, '{"scene": "rain"}'),
  (gen_random_uuid(), 'scene-embers', 'Hellfire', 'Embers rising off something still burning.', 'COSMETIC', 'SCENE', 150, '{"scene": "embers"}'),
  (gen_random_uuid(), 'scene-feathers', 'Fallen feathers', 'Black feathers, coming down slowly.', 'COSMETIC', 'SCENE', 150, '{"scene": "feathers"}'),
  (gen_random_uuid(), 'scene-speed', 'Speed Force', 'Everything a blur, and lightning in it.', 'COSMETIC', 'SCENE', 150, '{"scene": "speed"}'),
  (gen_random_uuid(), 'scene-stars', 'Deep space', 'A slow drift of stars, and the odd one falling.', 'COSMETIC', 'SCENE', 150, '{"scene": "stars"}'),
  (gen_random_uuid(), 'scene-lantern', 'Lantern light', 'Green rings spreading from a power battery.', 'COSMETIC', 'SCENE', 150, '{"scene": "lantern"}'),
  (gen_random_uuid(), 'scene-bubbles', 'Below the waves', 'Bubbles, and light from the surface.', 'COSMETIC', 'SCENE', 150, '{"scene": "bubbles"}'),
  (gen_random_uuid(), 'scene-snow', 'Fortress snow', 'Quiet Arctic snow.', 'COSMETIC', 'SCENE', 150, '{"scene": "snow"}')
ON CONFLICT ("sku") DO NOTHING;
