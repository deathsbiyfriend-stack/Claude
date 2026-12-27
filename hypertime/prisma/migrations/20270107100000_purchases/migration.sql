-- Everything bought in the shop, so that it can be shown and returned.
CREATE TABLE "purchases" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" UUID,
    "characterId" UUID,
    "name" TEXT NOT NULL,
    "type" "ItemType" NOT NULL,
    "cost" INTEGER NOT NULL,
    "boostCoins" INTEGER NOT NULL DEFAULT 0,
    "undo" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fullUntil" TIMESTAMP(3) NOT NULL,
    "refundedAt" TIMESTAMP(3),
    "refund" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "purchases_userId_createdAt_idx" ON "purchases"("userId", "createdAt");
CREATE INDEX "purchases_itemId_idx" ON "purchases"("itemId");
CREATE INDEX "purchases_characterId_idx" ON "purchases"("characterId");
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "shop_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- What was bought before today is in the list of coins. Everybody gets a week from now to return any of it.
INSERT INTO "purchases" ("id", "userId", "itemId", "name", "type", "cost", "boostCoins", "createdAt", "fullUntil")
SELECT gen_random_uuid(), t."userId", i."id", b."name", COALESCE(i."type", 'COSMETIC'), -t."amount",
       -- Coins from a boost are spent first, so this is never fewer than there really were.
       CASE WHEN i."type" IN ('RANK_UP', 'ATTRIBUTE_UP', 'RESISTANCE', 'CONSUMABLE') THEN 0
            ELSE LEAST(-t."amount", (SELECT COALESCE(SUM(p."amount"), 0) FROM "coin_transactions" p WHERE p."userId" = t."userId" AND p."dedupeKey" LIKE 'booster:%' AND p."createdAt" <= t."createdAt")) END,
       t."createdAt", CURRENT_TIMESTAMP + INTERVAL '7 days'
FROM "coin_transactions" t
CROSS JOIN LATERAL (SELECT regexp_replace(substr(t."reason", 8), ', for half of [0-9]+ as a booster$', '') AS "name") b
LEFT JOIN LATERAL (
  SELECT s."id", s."type" FROM "shop_items" s
  LEFT JOIN "inventory" v ON v."itemId" = s."id" AND v."userId" = t."userId"
  WHERE s."name" = b."name" ORDER BY (v."id" IS NULL), s."id" LIMIT 1
) i ON true
WHERE t."amount" < 0 AND t."reason" LIKE 'Bought %';

INSERT INTO "purchases" ("id", "userId", "itemId", "name", "type", "cost", "createdAt", "fullUntil")
SELECT gen_random_uuid(), t."userId", (SELECT s."id" FROM "shop_items" s WHERE s."type" = 'RANK_UP' ORDER BY s."id" LIMIT 1), t."reason", 'RANK_UP', -t."amount", t."createdAt", CURRENT_TIMESTAMP + INTERVAL '7 days'
FROM "coin_transactions" t WHERE t."amount" < 0 AND t."reason" LIKE 'Raised %';

-- What each post was worth to its author, from the same list. That way a post that is taken down gives back what it really brought in.
ALTER TABLE "posts" ADD COLUMN "paidFor" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "paidCoins" INTEGER NOT NULL DEFAULT 0;

WITH paid AS (
  SELECT p."id",
         count(*) OVER (PARTITION BY p."authorId", h."title") AS together,
         (SELECT SUM(t."amount") FROM "coin_transactions" t WHERE t."userId" = p."authorId" AND t."amount" > 0 AND t."reason" LIKE 'Wrote %' AND right(t."reason", length(h."title") + 5) = 'in "' || h."title" || '"') AS everything,
         (SELECT t."amount" FROM "coin_transactions" t WHERE t."userId" = p."authorId" AND t."amount" > 0 AND t."reason" = 'Wrote ' || trim(to_char(p."paidLength", 'FM999,999,999')) || ' characters in "' || h."title" || '"' ORDER BY t."createdAt" DESC LIMIT 1) AS exactly
  FROM "posts" p JOIN "threads" h ON h."id" = p."threadId"
  WHERE p."paidLength" > 0
)
UPDATE "posts" SET "paidFor" = w."coins", "paidCoins" = w."coins"
FROM (SELECT "id", COALESCE(CASE WHEN together = 1 THEN everything ELSE exactly END, 0)::int AS "coins" FROM paid) w
WHERE w."id" = "posts"."id" AND w."coins" > 0;

-- A joke that would now be a wrong promise.
UPDATE "shop_items" SET "description" = 'Step right up. Everybody wins a prize.' WHERE "sku" = 'font-carnival' AND "description" = 'Step right up. No refunds.';
