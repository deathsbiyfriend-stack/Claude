CREATE TYPE "SkirmishJoin" AS ENUM ('OPEN', 'INVITE');

CREATE TYPE "SkirmishOutcome" AS ENUM ('A', 'B', 'DRAW', 'CANCELLED');

CREATE TYPE "SkirmishSide" AS ENUM ('A', 'B');

-- Moves that heal, shield or step in for somebody, next to attacks and passives.
ALTER TYPE "AbilityType" ADD VALUE 'SUPPORT';

-- Two teams against each other: skirmishes, who is in them, and everybody's record.
ALTER TYPE "EncounterKind" ADD VALUE 'SKIRMISH';

ALTER TABLE "users" ADD COLUMN     "skirmishLosses" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "skirmishWins" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "characters" ADD COLUMN     "skirmishLosses" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "skirmishWins" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "abilities" ADD COLUMN     "lasts" INTEGER,
ADD COLUMN     "reach" TEXT,
ADD COLUMN     "support" TEXT,
ADD COLUMN     "twist" TEXT;

CREATE TABLE "skirmishes" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "nameA" TEXT NOT NULL DEFAULT 'Team A',
    "nameB" TEXT NOT NULL DEFAULT 'Team B',
    "roomA" INTEGER NOT NULL DEFAULT 4,
    "roomB" INTEGER NOT NULL DEFAULT 4,
    "join" "SkirmishJoin" NOT NULL DEFAULT 'OPEN',
    "allReady" BOOLEAN NOT NULL DEFAULT false,
    "askedAt" TIMESTAMP(3),
    "hours" INTEGER,
    "roundLimit" INTEGER,
    "friendlyFire" BOOLEAN NOT NULL DEFAULT false,
    "state" JSONB,
    "pending" JSONB NOT NULL DEFAULT '[]',
    "deadline" TIMESTAMP(3),
    "nudges" INTEGER NOT NULL DEFAULT 0,
    "pausedAt" TIMESTAMP(3),
    "timeLeft" INTEGER,
    "pauses" INTEGER NOT NULL DEFAULT 0,
    "outcome" "SkirmishOutcome",
    "how" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "summary" JSONB,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "settledAt" TIMESTAMP(3),
    "rematchOfId" UUID,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skirmishes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "skirmish_seats" (
    "id" UUID NOT NULL,
    "fightId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "side" "SkirmishSide" NOT NULL,
    "status" "SeatStatus" NOT NULL DEFAULT 'IN',
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "score" INTEGER NOT NULL DEFAULT 0,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "mvp" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skirmish_seats_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "skirmishes_encounterId_key" ON "skirmishes"("encounterId");

CREATE INDEX "skirmishes_ownerId_idx" ON "skirmishes"("ownerId");

CREATE INDEX "skirmishes_deadline_idx" ON "skirmishes"("deadline");

CREATE INDEX "skirmishes_outcome_endedAt_idx" ON "skirmishes"("outcome", "endedAt");

CREATE INDEX "skirmishes_rematchOfId_idx" ON "skirmishes"("rematchOfId");

CREATE INDEX "skirmish_seats_userId_status_idx" ON "skirmish_seats"("userId", "status");

CREATE INDEX "skirmish_seats_characterId_idx" ON "skirmish_seats"("characterId");

CREATE UNIQUE INDEX "skirmish_seats_fightId_characterId_key" ON "skirmish_seats"("fightId", "characterId");

ALTER TABLE "skirmishes" ADD CONSTRAINT "skirmishes_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skirmishes" ADD CONSTRAINT "skirmishes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skirmishes" ADD CONSTRAINT "skirmishes_rematchOfId_fkey" FOREIGN KEY ("rematchOfId") REFERENCES "skirmishes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "skirmish_seats" ADD CONSTRAINT "skirmish_seats_fightId_fkey" FOREIGN KEY ("fightId") REFERENCES "skirmishes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skirmish_seats" ADD CONSTRAINT "skirmish_seats_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skirmish_seats" ADD CONSTRAINT "skirmish_seats_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
