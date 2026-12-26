-- These used to be a fixed list in the code. Forums that are already running get them here, once,
-- so a board an admin deletes later stays deleted. Separate from the last migration because Postgres
-- will not use a new enum value in the transaction that adds it.
INSERT INTO "boards" ("id", "slug", "name", "about", "art", "section", "inCharacter", "order") VALUES
  (gen_random_uuid(), 'metropolis', 'Metropolis', 'The Daily Planet, LexCorp and whatever just fell out of the sky.', '/art/boards/metropolis.webp', 'Earth', true, 10),
  (gen_random_uuid(), 'gotham', 'Gotham City', 'Rooftops, the Narrows, Arkham. Most of it happens after dark.', '/art/boards/gotham.webp', 'Earth', true, 20),
  (gen_random_uuid(), 'central-city', 'Central City', 'Speedsters, Rogues and the Keystone side of the river.', '/art/boards/central-city.webp', 'Earth', true, 30),
  (gen_random_uuid(), 'themyscira', 'Themyscira', 'The island, its oracles and the gods who never leave it alone.', '/art/boards/themyscira.webp', 'Earth', true, 40),
  (gen_random_uuid(), 'atlantis', 'Atlantis', 'The seven seas, the throne and everyone who thinks it is theirs.', '/art/boards/atlantis.webp', 'Earth', true, 50),
  (gen_random_uuid(), 'watchtower', 'The Watchtower', 'League business, crossovers and events too big for one city.', '/art/boards/watchtower.webp', 'Beyond', true, 60),
  (gen_random_uuid(), 'oa', 'Oa and the Sectors', 'The Lantern Corps, all 3,600 sectors and the empires between them.', '/art/boards/oa.webp', 'Beyond', true, 70),
  (gen_random_uuid(), 'apokolips', 'Apokolips and New Genesis', 'Darkseid, the New Gods and the war that never ends.', '/art/boards/apokolips.webp', 'Beyond', true, 80),
  (gen_random_uuid(), 'plotting', 'Plotting', 'Find partners, pitch arcs and agree the shape of a story before it starts.', '/art/boards/plotting.webp', 'Out of character', false, 90),
  (gen_random_uuid(), 'lounge', 'Lounge', 'New issues, films, introductions and everything off the page.', '/art/boards/lounge.webp', 'Out of character', false, 100);

INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design") VALUES
  (gen_random_uuid(), 'canon-slot', 'Canon slot', 'Room for one more canon character. Everyone starts with two and can go up to four.', 'CANON_SLOT', NULL, 250, '{}'),
  (gen_random_uuid(), 'oc-token', 'OC token', 'Lets you apply with one original character. It is spent when you send the sheet in.', 'OC_TOKEN', NULL, 100, '{}'),
  (gen_random_uuid(), 'custom-banner', 'Your own banner', 'Put any picture you like across the top of your profile, and change it whenever you want.', 'COSMETIC', 'BANNER', 400, '{"custom": true}')
ON CONFLICT ("sku") DO NOTHING;
