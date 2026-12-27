
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pictureDeniedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "card_looks" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "use" TEXT,
    "design" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "card_looks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_pictures" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "file" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "blur" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "card_pictures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thread_looks" (
    "threadId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "lookId" UUID NOT NULL,

    CONSTRAINT "thread_looks_pkey" PRIMARY KEY ("threadId","characterId")
);

-- CreateIndex
CREATE UNIQUE INDEX "card_looks_characterId_use_key" ON "card_looks"("characterId", "use");

-- CreateIndex
CREATE UNIQUE INDEX "card_looks_characterId_name_key" ON "card_looks"("characterId", "name");

-- CreateIndex
CREATE INDEX "card_pictures_characterId_idx" ON "card_pictures"("characterId");

-- CreateIndex
CREATE INDEX "card_pictures_moderationStatus_createdAt_idx" ON "card_pictures"("moderationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "thread_looks_characterId_idx" ON "thread_looks"("characterId");

-- CreateIndex
CREATE INDEX "thread_looks_lookId_idx" ON "thread_looks"("lookId");

-- AddForeignKey
ALTER TABLE "card_looks" ADD CONSTRAINT "card_looks_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_pictures" ADD CONSTRAINT "card_pictures_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_looks" ADD CONSTRAINT "thread_looks_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_looks" ADD CONSTRAINT "thread_looks_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_looks" ADD CONSTRAINT "thread_looks_lookId_fkey" FOREIGN KEY ("lookId") REFERENCES "card_looks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

