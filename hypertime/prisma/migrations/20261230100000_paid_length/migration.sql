-- How much of each post its author has been paid for, now that writing earns coins.
ALTER TABLE "posts" ADD COLUMN "paidLength" INTEGER NOT NULL DEFAULT 0;

-- Posts from before this count as settled, so editing an old one only pays for what is added to it.
UPDATE "posts" SET "paidLength" = length("content")
WHERE "moderationStatus" = 'APPROVED'
   OR EXISTS (SELECT 1 FROM "coin_transactions" c WHERE c."dedupeKey" = 'post:' || "posts"."id" || ':approved');
