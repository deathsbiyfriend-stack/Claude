-- Two more places on Earth, for boards that forums have added themselves. Somebody from the staff may have drawn one in the meantime, and then theirs stays.
INSERT INTO "map_regions" ("id", "worldId", "slug", "name", "about", "shapeType", "geometry", "color", "opensKey", "isHidden", "isCanon", "order") VALUES
  ('66947796-2e51-836d-a4a0-9536d93fac05', '28ca978d-c70c-852e-a884-cca70cfe3901', 'london', 'London', 'Rain, cigarettes, and something under the streets that knows your name.', 'CIRCLE', '{"cx":1084,"cy":538,"r":17}', '#a58a8f', NULL, false, true, 27),
  ('bb78b58a-ad6e-8a41-a8d6-1d758420d450', '28ca978d-c70c-852e-a884-cca70cfe3901', 'salem', 'Salem', 'There is a tower here without a door. Most days there is no tower either.', 'CIRCLE', '{"cx":752,"cy":563,"r":12}', '#d0b45a', NULL, false, true, 28)
ON CONFLICT DO NOTHING;

INSERT INTO "map_pins" ("id", "worldId", "regionId", "name", "about", "x", "y", "icon", "isCanon", "moderationStatus", "updatedAt")
SELECT pin.id::uuid, pin.world::uuid, pin.place::uuid, pin.name, pin.about, pin.x, pin.y, pin.icon, true, 'APPROVED', CURRENT_TIMESTAMP FROM (VALUES
  ('b9feb7e3-d86c-8ee0-ac5f-f574c4b67cac', '28ca978d-c70c-852e-a884-cca70cfe3901', 'bb78b58a-ad6e-8a41-a8d6-1d758420d450', 'The Tower of Fate', 'If you can see the way in, you were expected.', 752, 563, 'key'),
  ('0a6dd18e-091f-8163-a909-1ef37a26efbb', '28ca978d-c70c-852e-a884-cca70cfe3901', '17f374b6-ea7e-8897-a1d0-c6a968b4f238', 'The Hall of Doom', 'It rises out of the swamp when they have something to discuss.', 428, 772, 'fortress')
) AS pin(id, world, place, name, about, x, y, icon) WHERE EXISTS (SELECT 1 FROM "map_regions" WHERE "id" = pin.place::uuid)
ON CONFLICT DO NOTHING;

-- Boards by these names are about these places, unless somebody has said otherwise.
UPDATE "boards" SET "locationRegionId" = "map_regions"."id" FROM (VALUES
  ('bludhaven', 'bludhaven'),
  ('fortress-of-solitude', 'arctic'),
  ('hall-of-doom', 'louisiana'),
  ('london', 'london'),
  ('titans-tower', 'san-francisco'),
  ('tower-of-fate', 'salem')
) AS place(board, slug) JOIN "map_worlds" ON "map_worlds"."key" = 'earth' JOIN "map_regions" ON "map_regions"."worldId" = "map_worlds"."id" AND "map_regions"."slug" = place.slug
WHERE "boards"."slug" = place.board AND "boards"."locationRegionId" IS NULL;

-- And so are their threads, and what the threads told.
UPDATE "threads" SET "locationRegionId" = "boards"."locationRegionId" FROM "boards" WHERE "threads"."category" = "boards"."slug" AND "boards"."slug" IN ('bludhaven', 'fortress-of-solitude', 'hall-of-doom', 'london', 'titans-tower', 'tower-of-fate') AND "threads"."locationRegionId" IS NULL;
UPDATE "timeline_events" SET "locationRegionId" = "threads"."locationRegionId" FROM "threads" WHERE "timeline_events"."threadId" = "threads"."id" AND "threads"."category" IN ('bludhaven', 'fortress-of-solitude', 'hall-of-doom', 'london', 'titans-tower', 'tower-of-fate') AND "timeline_events"."locationRegionId" IS NULL;
