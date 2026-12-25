-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'MODERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED');

-- CreateEnum
CREATE TYPE "CosmeticType" AS ENUM ('OUTFIT', 'EMBLEM', 'WEAPON', 'BANNER');

-- CreateEnum
CREATE TYPE "ItemType" AS ENUM ('RANK_UP', 'ATTRIBUTE_UP', 'COSMETIC', 'CONSUMABLE');

-- CreateEnum
CREATE TYPE "Attribute" AS ENUM ('STRENGTH', 'SPEED', 'INTELLIGENCE', 'DURABILITY', 'ENERGY', 'COMBAT');

-- CreateEnum
CREATE TYPE "AbilityType" AS ENUM ('ACTIVE', 'PASSIVE', 'TRAVEL');

-- CreateEnum
CREATE TYPE "PostKind" AS ENUM ('STORY', 'COMBAT');

-- CreateEnum
CREATE TYPE "CodexCategory" AS ENUM ('CONCEPT', 'CHARACTER', 'LOCATION', 'TEAM');

-- CreateEnum
CREATE TYPE "EncounterStatus" AS ENUM ('CHALLENGED', 'ACTIVE', 'ENDED', 'DECLINED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "coins" INTEGER NOT NULL DEFAULT 0,
    "avatarUrl" TEXT,
    "bio" TEXT,
    "themeSongUrl" TEXT,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "characters" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "alias" TEXT,
    "species" TEXT,
    "backstory" TEXT NOT NULL,
    "portraitUrl" TEXT,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_stats" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "strength" INTEGER NOT NULL DEFAULT 10,
    "speed" INTEGER NOT NULL DEFAULT 10,
    "intelligence" INTEGER NOT NULL DEFAULT 10,
    "durability" INTEGER NOT NULL DEFAULT 10,
    "energy" INTEGER NOT NULL DEFAULT 10,
    "combat" INTEGER NOT NULL DEFAULT 10,
    "total" INTEGER NOT NULL DEFAULT 60,
    "rank" TEXT NOT NULL DEFAULT 'Epic',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "character_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abilities" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" "AbilityType" NOT NULL,
    "attribute" "Attribute" NOT NULL DEFAULT 'ENERGY',
    "cost" INTEGER NOT NULL DEFAULT 0,
    "cooldown" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "abilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_cosmetics" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "type" "CosmeticType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_cosmetics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "factions" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "motto" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "factions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faction_members" (
    "id" UUID NOT NULL,
    "factionId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faction_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "threads" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "authorId" UUID NOT NULL,
    "factionId" UUID,
    "themeSongUrl" TEXT,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "lastPostAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posts" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "characterId" UUID,
    "content" TEXT NOT NULL,
    "parentId" UUID,
    "kind" "PostKind" NOT NULL DEFAULT 'STORY',
    "combatLog" JSONB,
    "isOpening" BOOLEAN NOT NULL DEFAULT false,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "modComment" TEXT,
    "modCommentPublic" BOOLEAN NOT NULL DEFAULT false,
    "staleNotifiedAt" TIMESTAMP(3),
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encounters" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "status" "EncounterStatus" NOT NULL DEFAULT 'CHALLENGED',
    "round" INTEGER NOT NULL DEFAULT 1,
    "turnCharacterId" UUID,
    "winnerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "encounters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "combatants" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "challenger" BOOLEAN NOT NULL DEFAULT false,
    "hp" INTEGER NOT NULL,
    "maxHp" INTEGER NOT NULL,
    "energy" INTEGER NOT NULL,
    "maxEnergy" INTEGER NOT NULL,
    "defending" BOOLEAN NOT NULL DEFAULT false,
    "cooldowns" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "combatants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "authorId" UUID NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codex_entries" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" "CodexCategory" NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL,
    "infobox" JSONB NOT NULL DEFAULT '[]',
    "imageUrl" TEXT,
    "sourceUrl" TEXT,
    "annotation" TEXT,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "importedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codex_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_items" (
    "id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" "ItemType" NOT NULL,
    "cosmeticType" "CosmeticType",
    "cost" INTEGER NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 1,
    "design" JSONB NOT NULL DEFAULT '{}',
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "shop_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "equipped" BOOLEAN NOT NULL DEFAULT false,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coin_transactions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coin_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rank_thresholds" (
    "id" UUID NOT NULL,
    "rankName" TEXT NOT NULL,
    "minTotal" INTEGER NOT NULL,
    "maxTotal" INTEGER,
    "hpBonus" INTEGER NOT NULL,
    "attackBonus" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "rank_thresholds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_actions" (
    "id" UUID NOT NULL,
    "moderatorId" UUID NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "href" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "characters_userId_idx" ON "characters"("userId");

-- CreateIndex
CREATE INDEX "characters_approved_idx" ON "characters"("approved");

-- CreateIndex
CREATE INDEX "characters_moderationStatus_submittedAt_idx" ON "characters"("moderationStatus", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "character_stats_characterId_key" ON "character_stats"("characterId");

-- CreateIndex
CREATE INDEX "character_stats_total_idx" ON "character_stats"("total");

-- CreateIndex
CREATE INDEX "abilities_characterId_idx" ON "abilities"("characterId");

-- CreateIndex
CREATE INDEX "character_cosmetics_itemId_idx" ON "character_cosmetics"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "character_cosmetics_characterId_type_key" ON "character_cosmetics"("characterId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "factions_slug_key" ON "factions"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "factions_name_key" ON "factions"("name");

-- CreateIndex
CREATE UNIQUE INDEX "faction_members_characterId_key" ON "faction_members"("characterId");

-- CreateIndex
CREATE INDEX "faction_members_factionId_idx" ON "faction_members"("factionId");

-- CreateIndex
CREATE INDEX "threads_authorId_idx" ON "threads"("authorId");

-- CreateIndex
CREATE INDEX "threads_factionId_idx" ON "threads"("factionId");

-- CreateIndex
CREATE INDEX "threads_category_pinned_lastPostAt_idx" ON "threads"("category", "pinned", "lastPostAt");

-- CreateIndex
CREATE INDEX "posts_threadId_createdAt_idx" ON "posts"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "posts_authorId_idx" ON "posts"("authorId");

-- CreateIndex
CREATE INDEX "posts_characterId_idx" ON "posts"("characterId");

-- CreateIndex
CREATE INDEX "posts_parentId_idx" ON "posts"("parentId");

-- CreateIndex
CREATE INDEX "posts_moderationStatus_createdAt_idx" ON "posts"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "encounters_threadId_status_idx" ON "encounters"("threadId", "status");

-- CreateIndex
CREATE INDEX "combatants_characterId_idx" ON "combatants"("characterId");

-- CreateIndex
CREATE UNIQUE INDEX "combatants_encounterId_characterId_key" ON "combatants"("encounterId", "characterId");

-- CreateIndex
CREATE INDEX "announcements_authorId_idx" ON "announcements"("authorId");

-- CreateIndex
CREATE INDEX "announcements_pinned_publishedAt_idx" ON "announcements"("pinned", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "codex_entries_title_key" ON "codex_entries"("title");

-- CreateIndex
CREATE INDEX "codex_entries_category_idx" ON "codex_entries"("category");

-- CreateIndex
CREATE INDEX "codex_entries_moderationStatus_idx" ON "codex_entries"("moderationStatus");

-- CreateIndex
CREATE INDEX "codex_entries_importedById_idx" ON "codex_entries"("importedById");

-- CreateIndex
CREATE UNIQUE INDEX "shop_items_sku_key" ON "shop_items"("sku");

-- CreateIndex
CREATE INDEX "inventory_itemId_idx" ON "inventory"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_userId_itemId_key" ON "inventory"("userId", "itemId");

-- CreateIndex
CREATE UNIQUE INDEX "coin_transactions_dedupeKey_key" ON "coin_transactions"("dedupeKey");

-- CreateIndex
CREATE INDEX "coin_transactions_userId_createdAt_idx" ON "coin_transactions"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "rank_thresholds_rankName_key" ON "rank_thresholds"("rankName");

-- CreateIndex
CREATE INDEX "moderation_actions_moderatorId_idx" ON "moderation_actions"("moderatorId");

-- CreateIndex
CREATE INDEX "moderation_actions_targetType_targetId_idx" ON "moderation_actions"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "moderation_actions_createdAt_idx" ON "moderation_actions"("createdAt");

-- CreateIndex
CREATE INDEX "notifications_userId_readAt_createdAt_idx" ON "notifications"("userId", "readAt", "createdAt");

-- AddForeignKey
ALTER TABLE "characters" ADD CONSTRAINT "characters_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_stats" ADD CONSTRAINT "character_stats_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abilities" ADD CONSTRAINT "abilities_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_cosmetics" ADD CONSTRAINT "character_cosmetics_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_cosmetics" ADD CONSTRAINT "character_cosmetics_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "shop_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faction_members" ADD CONSTRAINT "faction_members_factionId_fkey" FOREIGN KEY ("factionId") REFERENCES "factions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faction_members" ADD CONSTRAINT "faction_members_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_factionId_fkey" FOREIGN KEY ("factionId") REFERENCES "factions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combatants" ADD CONSTRAINT "combatants_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combatants" ADD CONSTRAINT "combatants_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codex_entries" ADD CONSTRAINT "codex_entries_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "shop_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coin_transactions" ADD CONSTRAINT "coin_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
