-- CreateEnum
CREATE TYPE "ComicRunType" AS ENUM ('SOLO', 'TEAM_BOOK', 'ARC', 'LIMITED_SERIES', 'ONGOING_SERIES', 'ONE_SHOT', 'ANNUAL', 'EVENT');

-- CreateEnum
CREATE TYPE "ComicRunStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'CANON', 'ONGOING', 'COMPLETED', 'HIATUS', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ComicCodeRating" AS ENUM ('ALL_AGES', 'TEEN', 'MATURE', 'ADULTS_ONLY');

-- CreateEnum
CREATE TYPE "ComicVariantType" AS ENUM ('MAIN', 'ALT', 'SKETCH', 'FOIL', 'HOLO', 'INCENTIVE');

-- CreateEnum
CREATE TYPE "ComicPageShape" AS ENUM ('STANDARD', 'WIDESCREEN', 'SQUARE', 'TABLOID', 'VERTICAL_STRIP');

-- CreateEnum
CREATE TYPE "ComicPanelGrid" AS ENUM ('CLASSIC_6', 'CLASSIC_9', 'SPLASH', 'TWIN', 'TRIPTYCH', 'ASYMMETRIC_4', 'ASYMMETRIC_5', 'CINEMATIC_2', 'Z_FLOW', 'WEBTOON');

-- CreateEnum
CREATE TYPE "ComicSplashStyle" AS ENUM ('FULL_BLEED', 'FRAMED', 'SPLIT');

-- CreateEnum
CREATE TYPE "ComicPictureUse" AS ENUM ('COVER', 'SPLASH', 'PIN_UP', 'AD', 'SOAPBOX', 'LOGO');

-- CreateEnum
CREATE TYPE "ComicLetterStatus" AS ENUM ('SUBMITTED', 'PUBLISHED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ComicNoPrizeStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ComicVoteKind" AS ENUM ('COVER', 'LETTER');

-- CreateEnum
CREATE TYPE "ComicAwardKind" AS ENUM ('LETTER_OF_THE_MONTH', 'COVER_OF_THE_MONTH', 'NO_PRIZE');

-- AlterEnum
ALTER TYPE "CosmeticType" ADD VALUE 'COMIC';

-- AlterTable
ALTER TABLE "pulse_posts" ADD COLUMN     "comicRunId" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "adultAt" TIMESTAMP(3),
ADD COLUMN     "comicDeniedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "comic_runs" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "series" TEXT,
    "type" "ComicRunType" NOT NULL,
    "status" "ComicRunStatus" NOT NULL DEFAULT 'DRAFT',
    "ownerId" UUID NOT NULL,
    "coverId" UUID,
    "codeRating" "ComicCodeRating" NOT NULL DEFAULT 'TEEN',
    "blurb" TEXT NOT NULL,
    "seriesBible" JSONB,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "faction" TEXT,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "issueCount" INTEGER NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3),
    "canonizedAt" TIMESTAMP(3),
    "newestAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "modComment" TEXT,
    "publisherImprint" TEXT NOT NULL DEFAULT 'SKEPSEIS COMICS',
    "subImprintId" UUID,
    "houseStylePreset" TEXT,
    "interior" JSONB,
    "tradeDress" JSONB,
    "soapboxTitle" TEXT,
    "soapboxBody" TEXT,
    "soapboxPictureId" UUID,
    "soapboxSignature" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_credits" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "userId" UUID,
    "name" TEXT,
    "role" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "comic_credits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_issues" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "issueNumber" INTEGER NOT NULL,
    "title" TEXT,
    "coverId" UUID,
    "nextIssueTeaser" TEXT,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "panelGrid" "ComicPanelGrid",
    "pageShape" "ComicPageShape",
    "leaveOut" UUID[] DEFAULT ARRAY[]::UUID[],
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_pictures" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "use" "ComicPictureUse" NOT NULL,
    "file" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "blur" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_pictures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_covers" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "madeForId" UUID,
    "name" TEXT NOT NULL,
    "layout" TEXT NOT NULL,
    "layersJson" JSONB NOT NULL,
    "accentColor" TEXT NOT NULL,
    "secondaryColor" TEXT NOT NULL,
    "artId" UUID,
    "print" TEXT,
    "printKey" TEXT,
    "blur" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_covers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_variants" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "type" "ComicVariantType" NOT NULL DEFAULT 'ALT',
    "label" TEXT,
    "finish" TEXT,
    "coverId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_letters" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "issueId" UUID,
    "authorId" UUID NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" "ComicLetterStatus" NOT NULL DEFAULT 'SUBMITTED',
    "response" TEXT,
    "respondedById" UUID,
    "publishedAt" TIMESTAMP(3),
    "reportedAt" TIMESTAMP(3),
    "reportedById" UUID,
    "reportNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_letters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_reading_orders" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "curatorId" UUID NOT NULL,
    "isOfficial" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_reading_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_reading_order_entries" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "comic_reading_order_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_order_votes" (
    "orderId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "helpful" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_order_votes_pkey" PRIMARY KEY ("orderId","userId")
);

-- CreateTable
CREATE TABLE "comic_reading_progress" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "runId" UUID,
    "orderId" UUID,
    "tradeId" UUID,
    "issueId" UUID NOT NULL,
    "place" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "read" UUID[] DEFAULT ARRAY[]::UUID[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_reading_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_first_appearances" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_first_appearances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_subscriptions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_no_prizes" (
    "id" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "issueId" UUID,
    "description" TEXT NOT NULL,
    "explanation" TEXT,
    "status" "ComicNoPrizeStatus" NOT NULL DEFAULT 'SUBMITTED',
    "modComment" TEXT,
    "awardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_no_prizes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_sub_imprints" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "logoId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_sub_imprints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_splashes" (
    "id" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "pictureId" UUID NOT NULL,
    "caption" TEXT,
    "style" "ComicSplashStyle" NOT NULL DEFAULT 'FULL_BLEED',
    "focusX" INTEGER NOT NULL DEFAULT 50,
    "focusY" INTEGER NOT NULL DEFAULT 35,

    CONSTRAINT "comic_splashes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_recaps" (
    "id" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "overrideBody" TEXT,
    "isDisabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "comic_recaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_house_ads" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "headline" TEXT NOT NULL,
    "body" TEXT,
    "pictureId" UUID,
    "placement" TEXT NOT NULL DEFAULT 'END',
    "position" INTEGER NOT NULL DEFAULT 0,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_house_ads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_pin_ups" (
    "id" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "pictureId" UUID NOT NULL,
    "caption" TEXT,
    "artistCredit" TEXT,
    "pinUpType" TEXT NOT NULL DEFAULT 'SOLO',
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "comic_pin_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_trade_paperbacks" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "ownerId" UUID NOT NULL,
    "coverId" UUID,
    "spineText" TEXT,
    "backBlurb" TEXT,
    "volumeNumber" INTEGER NOT NULL DEFAULT 1,
    "extras" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_trade_paperbacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_trade_entries" (
    "id" UUID NOT NULL,
    "tradeId" UUID NOT NULL,
    "issueId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "comic_trade_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_interior_presets" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "isFree" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "comic_interior_presets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_votes" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "ComicVoteKind" NOT NULL,
    "month" TEXT NOT NULL,
    "coverId" UUID,
    "letterId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_winners" (
    "id" UUID NOT NULL,
    "kind" "ComicVoteKind" NOT NULL,
    "month" TEXT NOT NULL,
    "coverId" UUID,
    "letterId" UUID,
    "title" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "runId" UUID,
    "votes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_winners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_picks" (
    "id" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "runId" UUID NOT NULL,
    "blurb" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "pickedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_picks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_awards" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "ComicAwardKind" NOT NULL,
    "aboutId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_awards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "comic_runs_ownerId_idx" ON "comic_runs"("ownerId");

-- CreateIndex
CREATE INDEX "comic_runs_status_type_idx" ON "comic_runs"("status", "type");

-- CreateIndex
CREATE INDEX "comic_runs_status_newestAt_idx" ON "comic_runs"("status", "newestAt");

-- CreateIndex
CREATE INDEX "comic_runs_coverId_idx" ON "comic_runs"("coverId");

-- CreateIndex
CREATE INDEX "comic_runs_subImprintId_idx" ON "comic_runs"("subImprintId");

-- CreateIndex
CREATE INDEX "comic_runs_soapboxPictureId_idx" ON "comic_runs"("soapboxPictureId");

-- CreateIndex
CREATE INDEX "comic_credits_userId_idx" ON "comic_credits"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_credits_runId_userId_role_key" ON "comic_credits"("runId", "userId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "comic_issues_threadId_key" ON "comic_issues"("threadId");

-- CreateIndex
CREATE INDEX "comic_issues_coverId_idx" ON "comic_issues"("coverId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_issues_runId_issueNumber_key" ON "comic_issues"("runId", "issueNumber");

-- CreateIndex
CREATE INDEX "comic_pictures_ownerId_use_idx" ON "comic_pictures"("ownerId", "use");

-- CreateIndex
CREATE INDEX "comic_pictures_moderationStatus_createdAt_idx" ON "comic_pictures"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "comic_covers_ownerId_idx" ON "comic_covers"("ownerId");

-- CreateIndex
CREATE INDEX "comic_covers_madeForId_idx" ON "comic_covers"("madeForId");

-- CreateIndex
CREATE INDEX "comic_covers_artId_idx" ON "comic_covers"("artId");

-- CreateIndex
CREATE INDEX "comic_variants_runId_idx" ON "comic_variants"("runId");

-- CreateIndex
CREATE INDEX "comic_variants_coverId_idx" ON "comic_variants"("coverId");

-- CreateIndex
CREATE INDEX "comic_letters_runId_status_idx" ON "comic_letters"("runId", "status");

-- CreateIndex
CREATE INDEX "comic_letters_issueId_idx" ON "comic_letters"("issueId");

-- CreateIndex
CREATE INDEX "comic_letters_authorId_idx" ON "comic_letters"("authorId");

-- CreateIndex
CREATE INDEX "comic_letters_reportedById_idx" ON "comic_letters"("reportedById");

-- CreateIndex
CREATE INDEX "comic_letters_status_publishedAt_idx" ON "comic_letters"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "comic_reading_orders_curatorId_idx" ON "comic_reading_orders"("curatorId");

-- CreateIndex
CREATE INDEX "comic_reading_order_entries_orderId_position_idx" ON "comic_reading_order_entries"("orderId", "position");

-- CreateIndex
CREATE INDEX "comic_reading_order_entries_issueId_idx" ON "comic_reading_order_entries"("issueId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_reading_order_entries_orderId_issueId_key" ON "comic_reading_order_entries"("orderId", "issueId");

-- CreateIndex
CREATE INDEX "comic_order_votes_userId_idx" ON "comic_order_votes"("userId");

-- CreateIndex
CREATE INDEX "comic_reading_progress_runId_idx" ON "comic_reading_progress"("runId");

-- CreateIndex
CREATE INDEX "comic_reading_progress_orderId_idx" ON "comic_reading_progress"("orderId");

-- CreateIndex
CREATE INDEX "comic_reading_progress_tradeId_idx" ON "comic_reading_progress"("tradeId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_reading_progress_userId_runId_key" ON "comic_reading_progress"("userId", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_reading_progress_userId_orderId_key" ON "comic_reading_progress"("userId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_reading_progress_userId_tradeId_key" ON "comic_reading_progress"("userId", "tradeId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_first_appearances_characterId_key" ON "comic_first_appearances"("characterId");

-- CreateIndex
CREATE INDEX "comic_first_appearances_issueId_idx" ON "comic_first_appearances"("issueId");

-- CreateIndex
CREATE INDEX "comic_subscriptions_runId_idx" ON "comic_subscriptions"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_subscriptions_userId_runId_key" ON "comic_subscriptions"("userId", "runId");

-- CreateIndex
CREATE INDEX "comic_no_prizes_reporterId_createdAt_idx" ON "comic_no_prizes"("reporterId", "createdAt");

-- CreateIndex
CREATE INDEX "comic_no_prizes_runId_idx" ON "comic_no_prizes"("runId");

-- CreateIndex
CREATE INDEX "comic_no_prizes_issueId_idx" ON "comic_no_prizes"("issueId");

-- CreateIndex
CREATE INDEX "comic_no_prizes_status_createdAt_idx" ON "comic_no_prizes"("status", "createdAt");

-- CreateIndex
CREATE INDEX "comic_sub_imprints_logoId_idx" ON "comic_sub_imprints"("logoId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_sub_imprints_ownerId_name_key" ON "comic_sub_imprints"("ownerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "comic_splashes_issueId_key" ON "comic_splashes"("issueId");

-- CreateIndex
CREATE INDEX "comic_splashes_pictureId_idx" ON "comic_splashes"("pictureId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_recaps_issueId_key" ON "comic_recaps"("issueId");

-- CreateIndex
CREATE INDEX "comic_house_ads_runId_idx" ON "comic_house_ads"("runId");

-- CreateIndex
CREATE INDEX "comic_house_ads_pictureId_idx" ON "comic_house_ads"("pictureId");

-- CreateIndex
CREATE INDEX "comic_house_ads_moderationStatus_createdAt_idx" ON "comic_house_ads"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "comic_pin_ups_issueId_idx" ON "comic_pin_ups"("issueId");

-- CreateIndex
CREATE INDEX "comic_pin_ups_pictureId_idx" ON "comic_pin_ups"("pictureId");

-- CreateIndex
CREATE INDEX "comic_trade_paperbacks_ownerId_idx" ON "comic_trade_paperbacks"("ownerId");

-- CreateIndex
CREATE INDEX "comic_trade_paperbacks_coverId_idx" ON "comic_trade_paperbacks"("coverId");

-- CreateIndex
CREATE INDEX "comic_trade_entries_tradeId_position_idx" ON "comic_trade_entries"("tradeId", "position");

-- CreateIndex
CREATE INDEX "comic_trade_entries_issueId_idx" ON "comic_trade_entries"("issueId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_trade_entries_tradeId_issueId_key" ON "comic_trade_entries"("tradeId", "issueId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_interior_presets_key_key" ON "comic_interior_presets"("key");

-- CreateIndex
CREATE INDEX "comic_votes_kind_month_idx" ON "comic_votes"("kind", "month");

-- CreateIndex
CREATE INDEX "comic_votes_coverId_idx" ON "comic_votes"("coverId");

-- CreateIndex
CREATE INDEX "comic_votes_letterId_idx" ON "comic_votes"("letterId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_votes_userId_kind_month_key" ON "comic_votes"("userId", "kind", "month");

-- CreateIndex
CREATE INDEX "comic_winners_coverId_idx" ON "comic_winners"("coverId");

-- CreateIndex
CREATE INDEX "comic_winners_letterId_idx" ON "comic_winners"("letterId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_winners_kind_month_key" ON "comic_winners"("kind", "month");

-- CreateIndex
CREATE INDEX "comic_picks_runId_idx" ON "comic_picks"("runId");

-- CreateIndex
CREATE INDEX "comic_picks_pickedById_idx" ON "comic_picks"("pickedById");

-- CreateIndex
CREATE UNIQUE INDEX "comic_picks_month_runId_key" ON "comic_picks"("month", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "comic_awards_userId_kind_aboutId_key" ON "comic_awards"("userId", "kind", "aboutId");

-- CreateIndex
CREATE INDEX "pulse_posts_comicRunId_idx" ON "pulse_posts"("comicRunId");

-- AddForeignKey
ALTER TABLE "pulse_posts" ADD CONSTRAINT "pulse_posts_comicRunId_fkey" FOREIGN KEY ("comicRunId") REFERENCES "comic_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_runs" ADD CONSTRAINT "comic_runs_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_runs" ADD CONSTRAINT "comic_runs_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_runs" ADD CONSTRAINT "comic_runs_subImprintId_fkey" FOREIGN KEY ("subImprintId") REFERENCES "comic_sub_imprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_runs" ADD CONSTRAINT "comic_runs_soapboxPictureId_fkey" FOREIGN KEY ("soapboxPictureId") REFERENCES "comic_pictures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_credits" ADD CONSTRAINT "comic_credits_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_credits" ADD CONSTRAINT "comic_credits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_issues" ADD CONSTRAINT "comic_issues_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_issues" ADD CONSTRAINT "comic_issues_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_issues" ADD CONSTRAINT "comic_issues_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_pictures" ADD CONSTRAINT "comic_pictures_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_covers" ADD CONSTRAINT "comic_covers_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_covers" ADD CONSTRAINT "comic_covers_madeForId_fkey" FOREIGN KEY ("madeForId") REFERENCES "comic_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_covers" ADD CONSTRAINT "comic_covers_artId_fkey" FOREIGN KEY ("artId") REFERENCES "comic_pictures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_variants" ADD CONSTRAINT "comic_variants_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_variants" ADD CONSTRAINT "comic_variants_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_letters" ADD CONSTRAINT "comic_letters_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_letters" ADD CONSTRAINT "comic_letters_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_letters" ADD CONSTRAINT "comic_letters_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_letters" ADD CONSTRAINT "comic_letters_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_orders" ADD CONSTRAINT "comic_reading_orders_curatorId_fkey" FOREIGN KEY ("curatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_order_entries" ADD CONSTRAINT "comic_reading_order_entries_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "comic_reading_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_order_entries" ADD CONSTRAINT "comic_reading_order_entries_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_order_votes" ADD CONSTRAINT "comic_order_votes_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "comic_reading_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_order_votes" ADD CONSTRAINT "comic_order_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_progress" ADD CONSTRAINT "comic_reading_progress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_progress" ADD CONSTRAINT "comic_reading_progress_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_progress" ADD CONSTRAINT "comic_reading_progress_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "comic_reading_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_reading_progress" ADD CONSTRAINT "comic_reading_progress_tradeId_fkey" FOREIGN KEY ("tradeId") REFERENCES "comic_trade_paperbacks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_first_appearances" ADD CONSTRAINT "comic_first_appearances_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_first_appearances" ADD CONSTRAINT "comic_first_appearances_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_subscriptions" ADD CONSTRAINT "comic_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_subscriptions" ADD CONSTRAINT "comic_subscriptions_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_no_prizes" ADD CONSTRAINT "comic_no_prizes_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_no_prizes" ADD CONSTRAINT "comic_no_prizes_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_no_prizes" ADD CONSTRAINT "comic_no_prizes_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_sub_imprints" ADD CONSTRAINT "comic_sub_imprints_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_sub_imprints" ADD CONSTRAINT "comic_sub_imprints_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "comic_pictures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_splashes" ADD CONSTRAINT "comic_splashes_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_splashes" ADD CONSTRAINT "comic_splashes_pictureId_fkey" FOREIGN KEY ("pictureId") REFERENCES "comic_pictures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_recaps" ADD CONSTRAINT "comic_recaps_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_house_ads" ADD CONSTRAINT "comic_house_ads_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_house_ads" ADD CONSTRAINT "comic_house_ads_pictureId_fkey" FOREIGN KEY ("pictureId") REFERENCES "comic_pictures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_pin_ups" ADD CONSTRAINT "comic_pin_ups_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_pin_ups" ADD CONSTRAINT "comic_pin_ups_pictureId_fkey" FOREIGN KEY ("pictureId") REFERENCES "comic_pictures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_trade_paperbacks" ADD CONSTRAINT "comic_trade_paperbacks_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_trade_paperbacks" ADD CONSTRAINT "comic_trade_paperbacks_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_trade_entries" ADD CONSTRAINT "comic_trade_entries_tradeId_fkey" FOREIGN KEY ("tradeId") REFERENCES "comic_trade_paperbacks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_trade_entries" ADD CONSTRAINT "comic_trade_entries_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "comic_issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_votes" ADD CONSTRAINT "comic_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_votes" ADD CONSTRAINT "comic_votes_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_votes" ADD CONSTRAINT "comic_votes_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "comic_letters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_winners" ADD CONSTRAINT "comic_winners_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "comic_covers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_winners" ADD CONSTRAINT "comic_winners_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "comic_letters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_picks" ADD CONSTRAINT "comic_picks_runId_fkey" FOREIGN KEY ("runId") REFERENCES "comic_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_picks" ADD CONSTRAINT "comic_picks_pickedById_fkey" FOREIGN KEY ("pickedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_awards" ADD CONSTRAINT "comic_awards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

