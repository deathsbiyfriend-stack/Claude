-- How big somebody is, next to how far they have come.
ALTER TABLE "character_stats" ADD COLUMN "scale" INTEGER NOT NULL DEFAULT 10;
-- Points and scale in one number. The database keeps it right by itself, whoever changes the points: see might() in lib/scale/rules.ts.
ALTER TABLE "character_stats" ADD COLUMN "might" INTEGER NOT NULL GENERATED ALWAYS AS (floor("total"::double precision * power(2::double precision, "scale"::double precision / 10::double precision - 1::double precision) + 0.5::double precision)) STORED;
CREATE INDEX "character_stats_might_idx" ON "character_stats"("might");

ALTER TABLE "characters" ADD COLUMN "restraint" TEXT, ADD COLUMN "scaleBy" TEXT, ADD COLUMN "scaleAsk" INTEGER, ADD COLUMN "scaleAskWhy" TEXT, ADD COLUMN "scaleAskAt" TIMESTAMP(3);
CREATE INDEX "characters_scaleAskAt_idx" ON "characters"("scaleAskAt") WHERE "scaleAskAt" IS NOT NULL;

-- Fights that have already begun have no scale here, and play on by the rules they began with.
ALTER TABLE "combatants" ADD COLUMN "scale" INTEGER, ADD COLUMN "shift" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "shiftNote" TEXT, ADD COLUMN "leverage" INTEGER;
