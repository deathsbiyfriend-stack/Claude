-- The seed only fills an empty shop, so forums that are already running get the fonts here.
-- lib/fonts.test.ts checks that this list and lib/fonts.ts agree.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design", "available") VALUES
  (gen_random_uuid(), 'font-note', 'Quick note font', 'Left on the fridge, or on a batarang.', 'COSMETIC', 'FONT', 60, '{"font":"note"}', true),
  (gen_random_uuid(), 'font-letter', 'Old letter font', 'Ink, paper and bad news.', 'COSMETIC', 'FONT', 60, '{"font":"letter"}', true),
  (gen_random_uuid(), 'font-scratch', 'Scratched font', 'Somebody has a riddle for you.', 'COSMETIC', 'FONT', 80, '{"font":"scratch"}', true),
  (gen_random_uuid(), 'font-folio', 'First edition font', 'Printed four hundred years ago.', 'COSMETIC', 'FONT', 80, '{"font":"folio"}', true),
  (gen_random_uuid(), 'font-romance', 'Love letter font', 'Sealed with something.', 'COSMETIC', 'FONT', 80, '{"font":"romance"}', true),
  (gen_random_uuid(), 'font-western', 'Wanted poster font', 'Dead or alive.', 'COSMETIC', 'FONT', 100, '{"font":"western"}', true),
  (gen_random_uuid(), 'font-stencil', 'Task force font', 'Painted on a crate nobody should open.', 'COSMETIC', 'FONT', 100, '{"font":"stencil"}', true),
  (gen_random_uuid(), 'font-arcade', 'Arcade font', 'Insert coin.', 'COSMETIC', 'FONT', 100, '{"font":"arcade"}', true),
  (gen_random_uuid(), 'font-speedway', 'Speedway font', 'Wide, low and very fast.', 'COSMETIC', 'FONT', 100, '{"font":"speedway"}', true),
  (gen_random_uuid(), 'font-swanky', 'Silver age font', 'Martinis, jet packs, monsters.', 'COSMETIC', 'FONT', 100, '{"font":"swanky"}', true),
  (gen_random_uuid(), 'font-carnival', 'Carnival font', 'Step right up. No refunds.', 'COSMETIC', 'FONT', 120, '{"font":"carnival"}', true),
  (gen_random_uuid(), 'font-tide', 'High tide font', 'Drifts a little, like everything down there.', 'COSMETIC', 'FONT', 120, '{"font":"tide"}', true),
  (gen_random_uuid(), 'font-deco', 'Gotham deco font', 'Gold doors and a string quartet.', 'COSMETIC', 'FONT', 120, '{"font":"deco"}', true),
  (gen_random_uuid(), 'font-royal', 'Royal court font', 'Your presence is requested.', 'COSMETIC', 'FONT', 120, '{"font":"royal"}', true),
  (gen_random_uuid(), 'font-grimoire', 'Grimoire font', 'Do not read it aloud.', 'COSMETIC', 'FONT', 120, '{"font":"grimoire"}', true),
  (gen_random_uuid(), 'font-olympus', 'Olympus font', 'The gods are not subtle.', 'COSMETIC', 'FONT', 150, '{"font":"olympus"}', true),
  (gen_random_uuid(), 'font-spellbook', 'Spellbook font', 'Copied out by candlelight.', 'COSMETIC', 'FONT', 150, '{"font":"spellbook"}', true),
  (gen_random_uuid(), 'font-mainman', 'Main man font', 'Loud, and proud of it.', 'COSMETIC', 'FONT', 150, '{"font":"mainman"}', true),
  (gen_random_uuid(), 'font-island', 'Paradise island font', 'Capitals with something to say.', 'COSMETIC', 'FONT', 150, '{"font":"island"}', true),
  (gen_random_uuid(), 'font-blood', 'Blood moon font', 'It is still dripping.', 'COSMETIC', 'FONT', 180, '{"font":"blood"}', true),
  (gen_random_uuid(), 'font-neon', 'Neon sign font', 'Open all night. Best kept big.', 'COSMETIC', 'FONT', 180, '{"font":"neon"}', true),
  (gen_random_uuid(), 'font-corrupted', 'Corrupted font', 'The signal is breaking up.', 'COSMETIC', 'FONT', 200, '{"font":"corrupted"}', true),
  (gen_random_uuid(), 'font-paint', 'Wet paint font', 'They cannot have gone far.', 'COSMETIC', 'FONT', 200, '{"font":"paint"}', true),
  (gen_random_uuid(), 'font-speedforce', 'Speed force font', 'Read it before it is gone.', 'COSMETIC', 'FONT', 200, '{"font":"speedforce"}', true)
ON CONFLICT ("sku") DO NOTHING;
