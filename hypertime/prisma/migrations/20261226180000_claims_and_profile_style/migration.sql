-- AlterEnum
ALTER TYPE "CosmeticType" ADD VALUE 'SCENE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "style" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "claimedAs" TEXT,
ADD COLUMN     "droppedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "characterId" UUID,
ADD COLUMN     "dropped" TEXT;

-- CreateIndex
CREATE INDEX "announcements_characterId_idx" ON "announcements"("characterId");

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Characters already in play are claimed, and so are approved ones whose latest edit is back in review.
-- Those go by the name on the last sheet a moderator read, not by the edit.
UPDATE "characters" c SET "claimedAs" = CASE WHEN c."approved" THEN COALESCE(NULLIF(c."alias", ''), c."name")
  ELSE COALESCE(NULLIF(c."reviewedSheet"->>'alias', ''), c."reviewedSheet"->>'name', c."name") END
WHERE c."approved" OR EXISTS (SELECT 1 FROM "coin_transactions" t WHERE t."dedupeKey" = 'character:' || c."id" || ':approved');
