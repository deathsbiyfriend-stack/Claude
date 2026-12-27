-- Rewards for boosting the Discord server. Nothing here changes anything that is already on the forum.
-- AlterTable
ALTER TABLE "shop_items" ADD COLUMN "earlyUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN "boostCoins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "boosterEndsAt" TIMESTAMP(3),
ADD COLUMN "boosterGift" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "boosterGiftUntil" TIMESTAMP(3),
ADD COLUMN "boosterReminded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "boosterSince" TIMESTAMP(3),
ADD COLUMN "boosterTier" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "boosters" (
    "id" UUID NOT NULL,
    "discordId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "since" TIMESTAMP(3),
    "boosts" INTEGER NOT NULL DEFAULT 0,
    "welcomed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boosters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booster_stipends" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "discordId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "coins" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booster_stipends_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "boosters_discordId_key" ON "boosters"("discordId");

-- CreateIndex
CREATE UNIQUE INDEX "booster_stipends_userId_period_key" ON "booster_stipends"("userId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "booster_stipends_discordId_period_key" ON "booster_stipends"("discordId", "period");

-- AddForeignKey
ALTER TABLE "booster_stipends" ADD CONSTRAINT "booster_stipends_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The seed only fills in a new forum, so one that is already running gets its three new trophies here.
-- lib/cards/catalog.test.ts checks that this list and lib/cards/catalog.ts agree.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design", "available") VALUES
  (gen_random_uuid(), 'card-frame-bash', 'Boost Bash frame', 'Confetti and gold, from the yearly party.', 'COSMETIC', 'CARD', 0, '{"part":"frame","key":"bash","trophy":true}', false),
  (gen_random_uuid(), 'card-plate-sixmonths', 'Half-year nameplate', 'For six months of boosting without a break.', 'COSMETIC', 'CARD', 0, '{"part":"plate","key":"sixmonths","trophy":true}', false),
  (gen_random_uuid(), 'card-plate-oneyear', 'Full-year nameplate', 'For a whole year of boosting.', 'COSMETIC', 'CARD', 0, '{"part":"plate","key":"oneyear","trophy":true}', false)
ON CONFLICT ("sku") DO NOTHING;
