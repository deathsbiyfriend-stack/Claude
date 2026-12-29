-- CreateEnum
CREATE TYPE "EncounterKind" AS ENUM ('DUEL', 'BOSS');

-- CreateEnum
CREATE TYPE "NemesisTier" AS ENUM ('ELITE', 'BOSS');

-- CreateEnum
CREATE TYPE "BossJoin" AS ENUM ('OPEN', 'APPROVAL', 'INVITE');

-- CreateEnum
CREATE TYPE "BossOutcome" AS ENUM ('HEROES', 'NEMESIS', 'RETREAT', 'DRAW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SeatStatus" AS ENUM ('INVITED', 'ASKED', 'IN', 'OUT');

-- CreateEnum
CREATE TYPE "NemesisTrophyKind" AS ENUM ('SLAYER', 'CHAMPION', 'LORD');

-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "isNemesis" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "nemesisLosses" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "nemesisWins" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "encounters" ADD COLUMN     "kind" "EncounterKind" NOT NULL DEFAULT 'DUEL';

-- CreateTable
CREATE TABLE "threat_files" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "tier" "NemesisTier" NOT NULL,
    "file" JSONB NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "threat_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boss_fights" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "nemesisId" UUID,
    "nemesisName" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "tier" "NemesisTier" NOT NULL,
    "file" JSONB NOT NULL,
    "arena" JSONB,
    "join" "BossJoin" NOT NULL DEFAULT 'OPEN',
    "seats" INTEGER NOT NULL,
    "hours" INTEGER NOT NULL,
    "state" JSONB,
    "pending" JSONB NOT NULL DEFAULT '[]',
    "deadline" TIMESTAMP(3),
    "nudged" BOOLEAN NOT NULL DEFAULT false,
    "pausedAt" TIMESTAMP(3),
    "timeLeft" INTEGER,
    "pauses" INTEGER NOT NULL DEFAULT 0,
    "outcome" "BossOutcome",
    "how" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "settledAt" TIMESTAMP(3),
    "eventId" UUID,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boss_fights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boss_seats" (
    "id" UUID NOT NULL,
    "fightId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "SeatStatus" NOT NULL DEFAULT 'IN',
    "score" INTEGER NOT NULL DEFAULT 0,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "mvp" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boss_seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boss_watches" (
    "fightId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boss_watches_pkey" PRIMARY KEY ("fightId","userId")
);

-- CreateTable
CREATE TABLE "boss_arenas" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "effects" JSONB NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boss_arenas_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "nemesis_trophies" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "nemesisId" UUID NOT NULL,
    "nemesisName" TEXT NOT NULL,
    "portraitUrl" TEXT,
    "kind" "NemesisTrophyKind" NOT NULL,
    "threadId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nemesis_trophies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "threat_files_characterId_key" ON "threat_files"("characterId");

-- CreateIndex
CREATE INDEX "threat_files_ownerId_idx" ON "threat_files"("ownerId");

-- CreateIndex
CREATE INDEX "threat_files_moderationStatus_submittedAt_idx" ON "threat_files"("moderationStatus", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "boss_fights_encounterId_key" ON "boss_fights"("encounterId");

-- CreateIndex
CREATE INDEX "boss_fights_nemesisId_idx" ON "boss_fights"("nemesisId");

-- CreateIndex
CREATE INDEX "boss_fights_ownerId_idx" ON "boss_fights"("ownerId");

-- CreateIndex
CREATE INDEX "boss_fights_deadline_idx" ON "boss_fights"("deadline");

-- CreateIndex
CREATE INDEX "boss_fights_outcome_endedAt_idx" ON "boss_fights"("outcome", "endedAt");

-- CreateIndex
CREATE INDEX "boss_seats_userId_status_idx" ON "boss_seats"("userId", "status");

-- CreateIndex
CREATE INDEX "boss_seats_characterId_idx" ON "boss_seats"("characterId");

-- CreateIndex
CREATE UNIQUE INDEX "boss_seats_fightId_characterId_key" ON "boss_seats"("fightId", "characterId");

-- CreateIndex
CREATE INDEX "boss_watches_userId_idx" ON "boss_watches"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "boss_arenas_name_key" ON "boss_arenas"("name");

-- CreateIndex
CREATE UNIQUE INDEX "nemesis_trophies_userId_nemesisId_kind_key" ON "nemesis_trophies"("userId", "nemesisId", "kind");

-- AddForeignKey
ALTER TABLE "threat_files" ADD CONSTRAINT "threat_files_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threat_files" ADD CONSTRAINT "threat_files_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_fights" ADD CONSTRAINT "boss_fights_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_fights" ADD CONSTRAINT "boss_fights_nemesisId_fkey" FOREIGN KEY ("nemesisId") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_fights" ADD CONSTRAINT "boss_fights_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_seats" ADD CONSTRAINT "boss_seats_fightId_fkey" FOREIGN KEY ("fightId") REFERENCES "boss_fights"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_seats" ADD CONSTRAINT "boss_seats_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_seats" ADD CONSTRAINT "boss_seats_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_watches" ADD CONSTRAINT "boss_watches_fightId_fkey" FOREIGN KEY ("fightId") REFERENCES "boss_fights"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boss_watches" ADD CONSTRAINT "boss_watches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nemesis_trophies" ADD CONSTRAINT "nemesis_trophies_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One Nemesis for each player. Prisma cannot write an index with a condition.
CREATE UNIQUE INDEX "characters_one_nemesis" ON "characters"("userId") WHERE "isNemesis";
-- And one open fight for each Nemesis.
CREATE UNIQUE INDEX "boss_fights_one_open" ON "boss_fights"("nemesisId") WHERE "outcome" IS NULL;

-- The first arenas: see lib/nemesis/arena.ts.
INSERT INTO "boss_arenas" ("key", "name", "about", "effects", "createdAt", "updatedAt") VALUES
  ('flooded', 'Flooded Streets', 'The harbour wall is gone. Everything below the second floor is water, and the power lines are down.', '[{"kind":"type","type":"electric","by":50},{"kind":"type","type":"heat","by":-25}]', now() + interval '0 milliseconds', now()),
  ('blackout', 'Blackout', 'Every light in the city went out at once. Aim at the sound and hope.', '[{"kind":"ban","extra":"precise"},{"kind":"ban","extra":"blinded"}]', now() + interval '1 milliseconds', now()),
  ('storm', 'The Storm', 'Wind that takes the breath out of you, and rain that takes your footing.', '[{"kind":"status","status":"exposed","every":3}]', now() + interval '2 milliseconds', now()),
  ('lazarus', 'Lazarus Chamber', 'Green light on the ceiling, green water on the floor. Nothing stays hurt for long down here.', '[{"kind":"mend","share":2}]', now() + interval '3 milliseconds', now()),
  ('ruins', 'The Ruins', 'Half a building, and most of it is about to come down. There is a wall to hide behind everywhere you look.', '[{"kind":"cover","by":25},{"kind":"type","type":"kinetic","by":25}]', now() + interval '4 milliseconds', now()),
  ('mirrors', 'Hall of Mirrors', 'Forty of them, and one is real. Nobody knows where to look.', '[{"kind":"mirrors"}]', now() + interval '5 milliseconds', now()),
  ('warzone', 'Warzone', 'It was somebody else’s war before you got here, and they are still shooting.', '[{"kind":"tick","share":2,"from":5}]', now() + interval '6 milliseconds', now()),
  ('phantom', 'The Phantom Zone', 'No sound, no weight, no time. Whatever you lose here, you do not get back.', '[{"kind":"barren"}]', now() + interval '7 milliseconds', now())
ON CONFLICT DO NOTHING;

-- The three frames that come out of a boss fight. Like every trophy they are in the shop's table to be owned, and never for sale.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design", "available") VALUES
  (gen_random_uuid(), 'card-frame-slayer', 'Nemesis Slayer frame', 'For everybody who was standing when a Nemesis was stopped.', 'COSMETIC', 'CARD', 0, '{"part":"frame","key":"slayer","trophy":true}', false),
  (gen_random_uuid(), 'card-frame-champion', 'Nemesis Champion frame', 'For the one who did the most to stop a Nemesis.', 'COSMETIC', 'CARD', 0, '{"part":"frame","key":"champion","trophy":true}', false),
  (gen_random_uuid(), 'card-frame-lord', 'Nemesis Lord frame', 'For whoever played a Nemesis nobody could stop.', 'COSMETIC', 'CARD', 0, '{"part":"frame","key":"lord","trophy":true}', false)
ON CONFLICT ("sku") DO NOTHING;
