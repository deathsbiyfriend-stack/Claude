-- CreateEnum
CREATE TYPE "ImmunityStatus" AS ENUM ('ASKED', 'GRANTED', 'ACTIVE', 'DENIED', 'ENDED');

-- AlterTable
ALTER TABLE "abilities" ADD COLUMN     "damageType" TEXT,
ADD COLUMN     "extra" TEXT,
ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'innate',
ADD COLUMN     "sources" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "resistances" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "weakTo" JSONB,
ADD COLUMN     "weaknessSwaps" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "weaknesses" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "combatants" ADD COLUMN     "statuses" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "immunities" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "weakness" TEXT NOT NULL,
    "weaknessReason" TEXT NOT NULL,
    "status" "ImmunityStatus" NOT NULL DEFAULT 'ASKED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grantedById" UUID,
    "grantedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "endedById" UUID,
    "endedAt" TIMESTAMP(3),
    "endedReason" TEXT,

    CONSTRAINT "immunities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "immunities_status_createdAt_idx" ON "immunities"("status", "createdAt");

-- CreateIndex
CREATE INDEX "immunities_characterId_idx" ON "immunities"("characterId");

-- AddForeignKey
ALTER TABLE "immunities" ADD CONSTRAINT "immunities_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "immunities" ADD CONSTRAINT "immunities_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "immunities" ADD CONSTRAINT "immunities_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
