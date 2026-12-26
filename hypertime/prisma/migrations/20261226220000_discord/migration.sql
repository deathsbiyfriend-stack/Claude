-- AlterTable
ALTER TABLE "moderation_actions" ADD COLUMN     "relayedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "relayedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "discord_links" (
    "userId" UUID NOT NULL,
    "discordId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "alerts" TEXT NOT NULL DEFAULT 'MAIN',
    "given" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discord_links_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "discord_codes" (
    "discordId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discord_codes_pkey" PRIMARY KEY ("discordId")
);

-- CreateTable
CREATE TABLE "discord_posts" (
    "key" TEXT NOT NULL,
    "channelId" TEXT,
    "messageId" TEXT,
    "open" BOOLEAN NOT NULL DEFAULT true,
    "state" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discord_posts_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "discord_state" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,

    CONSTRAINT "discord_state_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "discord_links_discordId_key" ON "discord_links"("discordId");

-- CreateIndex
CREATE UNIQUE INDEX "discord_codes_codeHash_key" ON "discord_codes"("codeHash");

-- CreateIndex
CREATE INDEX "discord_posts_open_idx" ON "discord_posts"("open");

-- AddForeignKey
ALTER TABLE "discord_links" ADD CONSTRAINT "discord_links_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

