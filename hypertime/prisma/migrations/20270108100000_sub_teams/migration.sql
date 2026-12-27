-- A character has one main team, and up to four sub-teams beside it. Whoever is on a team now has it as their main one.
ALTER TABLE "faction_members" ADD COLUMN "place" INTEGER NOT NULL DEFAULT 0;
DROP INDEX "faction_members_characterId_key";
CREATE UNIQUE INDEX "faction_members_characterId_place_key" ON "faction_members"("characterId", "place");
CREATE UNIQUE INDEX "faction_members_characterId_factionId_key" ON "faction_members"("characterId", "factionId");

-- The seed only fills an empty database. lib/factions.test.ts checks that this row and lib/factions.ts agree.
INSERT INTO "factions" ("id", "slug", "name", "motto", "about", "color") VALUES
  (gen_random_uuid(), 'gotham-knights', 'Gotham Knights', 'Nobody works Gotham alone.', 'The family Batman says he never meant to have. Robins past and present, more than one Batgirl, a butler with opinions, and whoever followed them home. They work one city, mostly at night, and every one of them was told to go to bed.', '#c9a227')
ON CONFLICT DO NOTHING;
