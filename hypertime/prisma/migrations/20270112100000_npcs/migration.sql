-- Supporting cast: characters that take no slot, and have no claim, phone, rank or immunity.
ALTER TABLE "characters" ADD COLUMN "isNpc" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isSystemNpc" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "deletedById" UUID,
ADD COLUMN "deletionReason" TEXT;
ALTER TABLE "posts" ADD COLUMN "characterGone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "npcDeniedAt" TIMESTAMP(3);

-- Who makes a fighter's moves. Up to now that was always the character's own player.
ALTER TABLE "combatants" ADD COLUMN "playedById" UUID;
UPDATE "combatants" SET "playedById" = c."userId" FROM "characters" c WHERE c.id = "combatants"."characterId";
CREATE INDEX "combatants_playedById_idx" ON "combatants"("playedById");

-- One player cannot have two NPCs by the same name. Different players can, and a deleted one does not count.
CREATE UNIQUE INDEX "characters_npc_name_key" ON "characters" ("userId", lower("name")) WHERE "isNpc" AND NOT "isSystemNpc" AND "droppedAt" IS NULL;
CREATE INDEX "characters_npc_cast_idx" ON "characters" ("userId") WHERE "isNpc" AND "droppedAt" IS NULL;
