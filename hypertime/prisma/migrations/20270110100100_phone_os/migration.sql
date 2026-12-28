-- The phone: lib/phone. New tables, one new column on users, and nothing that is already on the forum changes.
-- CreateEnum
CREATE TYPE "PulsePostVisibility" AS ENUM ('PUBLIC', 'FRIENDS');

-- CreateEnum
CREATE TYPE "DMThreadKind" AS ENUM ('DIRECT', 'GROUP');

-- CreateEnum
CREATE TYPE "PhoneMessageType" AS ENUM ('TEXT', 'SYSTEM');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "activePhoneId" UUID;

-- CreateTable
CREATE TABLE "phone_accounts" (
    "id" UUID NOT NULL,
    "characterId" UUID,
    "handle" TEXT NOT NULL,
    "handleNorm" TEXT,
    "displayName" TEXT NOT NULL,
    "bio" TEXT,
    "avatarUrl" TEXT,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "handleChanged" BOOLEAN NOT NULL DEFAULT false,
    "skinKey" TEXT,
    "wallpaperImageId" UUID,
    "accentColor" TEXT,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "phone_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reserved_handles" (
    "handleNorm" TEXT NOT NULL,
    "reservedFor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reserved_handles_pkey" PRIMARY KEY ("handleNorm")
);

-- CreateTable
CREATE TABLE "phone_blocks" (
    "userId" UUID NOT NULL,
    "blockedId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_blocks_pkey" PRIMARY KEY ("userId","blockedId")
);

-- CreateTable
CREATE TABLE "pulse_follows" (
    "followerId" UUID NOT NULL,
    "followingId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_follows_pkey" PRIMARY KEY ("followerId","followingId")
);

-- CreateTable
CREATE TABLE "pulse_posts" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "writtenById" UUID,
    "content" TEXT NOT NULL,
    "visibility" "PulsePostVisibility" NOT NULL DEFAULT 'PUBLIC',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "threadId" UUID,
    "timelineEventId" UUID,
    "newsKey" TEXT,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pulse_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_images" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "slot" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "focalX" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "focalY" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "blur" TEXT NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "place" INTEGER NOT NULL DEFAULT 0,
    "postId" UUID,
    "commentId" UUID,
    "statusId" UUID,
    "messageId" UUID,
    "threadId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_comments" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pulse_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_likes" (
    "postId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_likes_pkey" PRIMARY KEY ("postId","accountId")
);

-- CreateTable
CREATE TABLE "pulse_polls" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_poll_options" (
    "id" UUID NOT NULL,
    "pollId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "voteCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "pulse_poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_poll_votes" (
    "pollId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "optionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_poll_votes_pkey" PRIMARY KEY ("pollId","accountId")
);

-- CreateTable
CREATE TABLE "pulse_statuses" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "visibility" "PulsePostVisibility" NOT NULL DEFAULT 'PUBLIC',
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pulse_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulse_status_views" (
    "statusId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "liked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulse_status_views_pkey" PRIMARY KEY ("statusId","accountId")
);

-- CreateTable
CREATE TABLE "phone_dm_threads" (
    "id" UUID NOT NULL,
    "kind" "DMThreadKind" NOT NULL DEFAULT 'DIRECT',
    "pair" TEXT,
    "name" TEXT,
    "createdById" UUID,
    "archivedAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_dm_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_dm_participants" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMP(3),
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "phone_dm_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_messages" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "type" "PhoneMessageType" NOT NULL DEFAULT 'TEXT',
    "content" TEXT NOT NULL,
    "systemEvent" JSONB,
    "editedAt" TIMESTAMP(3),
    "editCount" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_message_reactions" (
    "messageId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_message_reactions_pkey" PRIMARY KEY ("messageId","accountId")
);

-- CreateTable
CREATE TABLE "phone_message_edits" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "previousContent" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_message_edits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_notifications" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "actorId" UUID,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "aboutId" UUID,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phone_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phone_reports" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "aboutId" UUID NOT NULL,
    "reporterId" UUID,
    "reportedUserId" UUID,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedById" UUID,
    "outcome" TEXT,

    CONSTRAINT "phone_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "phone_accounts_characterId_key" ON "phone_accounts"("characterId");

-- CreateIndex
CREATE UNIQUE INDEX "phone_accounts_handleNorm_key" ON "phone_accounts"("handleNorm");

-- CreateIndex
CREATE UNIQUE INDEX "phone_accounts_wallpaperImageId_key" ON "phone_accounts"("wallpaperImageId");

-- CreateIndex
CREATE INDEX "phone_blocks_blockedId_idx" ON "phone_blocks"("blockedId");

-- CreateIndex
CREATE INDEX "pulse_follows_followingId_idx" ON "pulse_follows"("followingId");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_posts_newsKey_key" ON "pulse_posts"("newsKey");

-- CreateIndex
CREATE INDEX "pulse_posts_authorId_createdAt_idx" ON "pulse_posts"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_posts_moderationStatus_createdAt_idx" ON "pulse_posts"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_posts_threadId_idx" ON "pulse_posts"("threadId");

-- CreateIndex
CREATE INDEX "pulse_posts_timelineEventId_idx" ON "pulse_posts"("timelineEventId");

-- CreateIndex
CREATE INDEX "pulse_posts_writtenById_idx" ON "pulse_posts"("writtenById");

-- CreateIndex
CREATE INDEX "pulse_posts_tags_idx" ON "pulse_posts" USING GIN ("tags");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_images_commentId_key" ON "pulse_images"("commentId");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_images_statusId_key" ON "pulse_images"("statusId");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_images_messageId_key" ON "pulse_images"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_images_threadId_key" ON "pulse_images"("threadId");

-- CreateIndex
CREATE INDEX "pulse_images_accountId_createdAt_idx" ON "pulse_images"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_images_postId_idx" ON "pulse_images"("postId");

-- CreateIndex
CREATE INDEX "pulse_comments_postId_createdAt_idx" ON "pulse_comments"("postId", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_comments_authorId_createdAt_idx" ON "pulse_comments"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_comments_moderationStatus_createdAt_idx" ON "pulse_comments"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_likes_accountId_createdAt_idx" ON "pulse_likes"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "pulse_polls_postId_key" ON "pulse_polls"("postId");

-- CreateIndex
CREATE INDEX "pulse_poll_options_pollId_order_idx" ON "pulse_poll_options"("pollId", "order");

-- CreateIndex
CREATE INDEX "pulse_poll_votes_optionId_idx" ON "pulse_poll_votes"("optionId");

-- CreateIndex
CREATE INDEX "pulse_poll_votes_accountId_idx" ON "pulse_poll_votes"("accountId");

-- CreateIndex
CREATE INDEX "pulse_statuses_accountId_expiresAt_idx" ON "pulse_statuses"("accountId", "expiresAt");

-- CreateIndex
CREATE INDEX "pulse_statuses_moderationStatus_createdAt_idx" ON "pulse_statuses"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "pulse_status_views_accountId_idx" ON "pulse_status_views"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "phone_dm_threads_pair_key" ON "phone_dm_threads"("pair");

-- CreateIndex
CREATE INDEX "phone_dm_threads_lastMessageAt_idx" ON "phone_dm_threads"("lastMessageAt");

-- CreateIndex
CREATE INDEX "phone_dm_participants_accountId_leftAt_idx" ON "phone_dm_participants"("accountId", "leftAt");

-- CreateIndex
CREATE UNIQUE INDEX "phone_dm_participants_threadId_accountId_key" ON "phone_dm_participants"("threadId", "accountId");

-- CreateIndex
CREATE INDEX "phone_messages_threadId_createdAt_idx" ON "phone_messages"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "phone_messages_senderId_idx" ON "phone_messages"("senderId");

-- CreateIndex
CREATE INDEX "phone_message_reactions_accountId_idx" ON "phone_message_reactions"("accountId");

-- CreateIndex
CREATE INDEX "phone_message_edits_messageId_editedAt_idx" ON "phone_message_edits"("messageId", "editedAt");

-- CreateIndex
CREATE INDEX "phone_notifications_accountId_readAt_createdAt_idx" ON "phone_notifications"("accountId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "phone_notifications_actorId_idx" ON "phone_notifications"("actorId");

-- CreateIndex
CREATE INDEX "phone_notifications_aboutId_idx" ON "phone_notifications"("aboutId");

-- CreateIndex
CREATE INDEX "phone_reports_closedAt_createdAt_idx" ON "phone_reports"("closedAt", "createdAt");

-- CreateIndex
CREATE INDEX "phone_reports_aboutId_idx" ON "phone_reports"("aboutId");

-- CreateIndex
CREATE INDEX "phone_reports_reporterId_idx" ON "phone_reports"("reporterId");

-- CreateIndex
CREATE INDEX "phone_reports_reportedUserId_idx" ON "phone_reports"("reportedUserId");

-- CreateIndex
CREATE INDEX "phone_reports_closedById_idx" ON "phone_reports"("closedById");

-- CreateIndex
CREATE INDEX "users_activePhoneId_idx" ON "users"("activePhoneId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_activePhoneId_fkey" FOREIGN KEY ("activePhoneId") REFERENCES "phone_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_accounts" ADD CONSTRAINT "phone_accounts_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_accounts" ADD CONSTRAINT "phone_accounts_wallpaperImageId_fkey" FOREIGN KEY ("wallpaperImageId") REFERENCES "pulse_images"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_blocks" ADD CONSTRAINT "phone_blocks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_blocks" ADD CONSTRAINT "phone_blocks_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_follows" ADD CONSTRAINT "pulse_follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_follows" ADD CONSTRAINT "pulse_follows_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_posts" ADD CONSTRAINT "pulse_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_posts" ADD CONSTRAINT "pulse_posts_writtenById_fkey" FOREIGN KEY ("writtenById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_posts" ADD CONSTRAINT "pulse_posts_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_posts" ADD CONSTRAINT "pulse_posts_timelineEventId_fkey" FOREIGN KEY ("timelineEventId") REFERENCES "timeline_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_postId_fkey" FOREIGN KEY ("postId") REFERENCES "pulse_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "pulse_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "pulse_statuses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "phone_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_images" ADD CONSTRAINT "pulse_images_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "phone_dm_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_comments" ADD CONSTRAINT "pulse_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "pulse_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_comments" ADD CONSTRAINT "pulse_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_likes" ADD CONSTRAINT "pulse_likes_postId_fkey" FOREIGN KEY ("postId") REFERENCES "pulse_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_likes" ADD CONSTRAINT "pulse_likes_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_polls" ADD CONSTRAINT "pulse_polls_postId_fkey" FOREIGN KEY ("postId") REFERENCES "pulse_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_poll_options" ADD CONSTRAINT "pulse_poll_options_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "pulse_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_poll_votes" ADD CONSTRAINT "pulse_poll_votes_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "pulse_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_poll_votes" ADD CONSTRAINT "pulse_poll_votes_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "pulse_poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_poll_votes" ADD CONSTRAINT "pulse_poll_votes_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_statuses" ADD CONSTRAINT "pulse_statuses_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_status_views" ADD CONSTRAINT "pulse_status_views_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "pulse_statuses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pulse_status_views" ADD CONSTRAINT "pulse_status_views_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_dm_participants" ADD CONSTRAINT "phone_dm_participants_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "phone_dm_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_dm_participants" ADD CONSTRAINT "phone_dm_participants_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_messages" ADD CONSTRAINT "phone_messages_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "phone_dm_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_messages" ADD CONSTRAINT "phone_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_message_reactions" ADD CONSTRAINT "phone_message_reactions_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "phone_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_message_reactions" ADD CONSTRAINT "phone_message_reactions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_message_edits" ADD CONSTRAINT "phone_message_edits_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "phone_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_notifications" ADD CONSTRAINT "phone_notifications_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_notifications" ADD CONSTRAINT "phone_notifications_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "phone_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_reports" ADD CONSTRAINT "phone_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_reports" ADD CONSTRAINT "phone_reports_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phone_reports" ADD CONSTRAINT "phone_reports_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- What the shop sells for it. The free ones, and the one boosters borrow, are only in lib/phone/skins.ts.
-- lib/phone/stock.test.ts checks that this list and that file agree.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cosmeticType", "cost", "design") VALUES
  (gen_random_uuid(), 'phone-modern', 'Titanium phone', 'Brushed metal, and nothing on it that does not have to be there.', 'COSMETIC', 'PHONE', 250, '{"skin":"modern"}'),
  (gen_random_uuid(), 'phone-comic', 'Splash page phone', 'Thick ink, loud dots, and a shadow that never lines up.', 'COSMETIC', 'PHONE', 300, '{"skin":"comic"}'),
  (gen_random_uuid(), 'phone-holo', 'Hologram phone', 'Made of light. It changes colour when nobody is looking.', 'COSMETIC', 'PHONE', 350, '{"skin":"holo"}'),
  (gen_random_uuid(), 'phone-speed', 'Speed Force phone', 'It has already sent the message you are about to write.', 'COSMETIC', 'PHONE', 450, '{"skin":"speed"}'),
  (gen_random_uuid(), 'phone-tide', 'Atlantean phone', 'Waterproof to eleven thousand metres. They had to be sure.', 'COSMETIC', 'PHONE', 450, '{"skin":"tide"}'),
  (gen_random_uuid(), 'phone-gotham', 'Gotham phone', 'Matte black. If the light comes on in the sky, look up.', 'COSMETIC', 'PHONE', 600, '{"skin":"gotham"}'),
  (gen_random_uuid(), 'phone-krypton', 'Krypton phone', 'Grown from a single crystal, somewhere very cold.', 'COSMETIC', 'PHONE', 600, '{"skin":"krypton"}')
ON CONFLICT ("sku") DO NOTHING;

-- Handles nobody can take for a character.
INSERT INTO "reserved_handles" ("handleNorm", "reservedFor") VALUES
  ('dailyplanet', 'The Daily Planet'),
  ('gothamgazette', 'The Gotham Gazette'),
  ('wgbsofficial', 'WGBS'),
  ('admin', 'Staff'),
  ('pulse', 'Pulse'),
  ('support', 'Staff')
ON CONFLICT DO NOTHING;

-- Three news desks, each with one post to say hello. They belong to no character, and admins can speak for them.
WITH desks AS (
  INSERT INTO "phone_accounts" ("id", "handle", "handleNorm", "displayName", "bio", "isVerified", "updatedAt") VALUES
    (gen_random_uuid(), 'dailyplanet', 'dailyplanet', 'Daily Planet', 'All the news that’s fit to print. Metropolis.', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'gothamgazette', 'gothamgazette', 'Gotham Gazette', 'Gotham’s paper of record since 1889.', true, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'wgbsofficial', 'wgbsofficial', 'WGBS', 'Broadcasting from Metropolis.', true, CURRENT_TIMESTAMP)
  ON CONFLICT DO NOTHING
  RETURNING "id", "handle"
)
INSERT INTO "pulse_posts" ("id", "authorId", "content", "newsKey", "moderationStatus", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "id", hello.content, 'welcome:' || desks."handle", 'APPROVED', CURRENT_TIMESTAMP - hello.ago, CURRENT_TIMESTAMP
FROM desks JOIN (VALUES
  ('dailyplanet', 'Welcome to Pulse. The Daily Planet is now on the feed. Send tips.', interval '3 seconds'),
  ('gothamgazette', 'The Gazette has joined Pulse. Crime blotter, obituaries, and the occasional editorial.', interval '2 seconds'),
  ('wgbsofficial', 'WGBS is live on Pulse. Follow for breaking news.', interval '1 second')
) AS hello(handle, content, ago) USING ("handle");
