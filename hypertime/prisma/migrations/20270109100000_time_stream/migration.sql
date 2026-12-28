-- The Time Stream: a shared past that players write themselves. It adds tables and one empty column, and changes nothing that was there.
-- CreateEnum
CREATE TYPE "TimelineEventType" AS ENUM ('EVENT', 'FIXED_POINT', 'FLASHPOINT', 'RUN_EVENT');

-- AlterTable
ALTER TABLE "threads" ADD COLUMN     "timelineEventId" UUID;

-- CreateTable
CREATE TABLE "timeline_eras" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "startYear" INTEGER NOT NULL,
    "endYear" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#C9A227',
    "protected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "timeline_eras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timeline_events" (
    "id" UUID NOT NULL,
    "eraId" UUID NOT NULL,
    "branchId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "dateLabel" TEXT,
    "sortOrder" DOUBLE PRECISION NOT NULL,
    "type" "TimelineEventType" NOT NULL DEFAULT 'EVENT',
    "authorId" UUID NOT NULL,
    "threadId" UUID,
    "runId" UUID,
    "characterIds" UUID[],
    "faction" TEXT,
    "causedByEventId" UUID,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "modComment" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timeline_branches" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "splitEventId" UUID NOT NULL,
    "parentBranchId" UUID,
    "createdById" UUID NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timeline_branches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "timeline_eras_order_key" ON "timeline_eras"("order");

-- CreateIndex
CREATE INDEX "timeline_events_eraId_sortOrder_idx" ON "timeline_events"("eraId", "sortOrder");

-- CreateIndex
CREATE INDEX "timeline_events_branchId_sortOrder_idx" ON "timeline_events"("branchId", "sortOrder");

-- CreateIndex
CREATE INDEX "timeline_events_moderationStatus_idx" ON "timeline_events"("moderationStatus");

-- CreateIndex
CREATE INDEX "timeline_events_authorId_idx" ON "timeline_events"("authorId");

-- CreateIndex
CREATE INDEX "timeline_events_causedByEventId_idx" ON "timeline_events"("causedByEventId");

-- CreateIndex
CREATE UNIQUE INDEX "timeline_branches_splitEventId_key" ON "timeline_branches"("splitEventId");

-- CreateIndex
CREATE INDEX "timeline_branches_parentBranchId_idx" ON "timeline_branches"("parentBranchId");

-- CreateIndex
CREATE INDEX "timeline_branches_createdById_idx" ON "timeline_branches"("createdById");

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_eraId_fkey" FOREIGN KEY ("eraId") REFERENCES "timeline_eras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "timeline_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_causedByEventId_fkey" FOREIGN KEY ("causedByEventId") REFERENCES "timeline_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_branches" ADD CONSTRAINT "timeline_branches_splitEventId_fkey" FOREIGN KEY ("splitEventId") REFERENCES "timeline_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_branches" ADD CONSTRAINT "timeline_branches_parentBranchId_fkey" FOREIGN KEY ("parentBranchId") REFERENCES "timeline_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_branches" ADD CONSTRAINT "timeline_branches_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Five eras, and nothing in them. The past stays open until somebody writes it. The last one is the present, which nobody can rename.
INSERT INTO "timeline_eras" ("id", "order", "startYear", "endYear", "name", "description", "color", "protected") VALUES
  (gen_random_uuid(), 1, 0, 3, 'The Early Days', 'Before anyone called them heroes. Scattered names, no teams.', '#8FA3C8', false),
  (gen_random_uuid(), 2, 4, 7, 'The First Age', 'The first teams form. The public notices. A new normal.', '#A9B8D4', false),
  (gen_random_uuid(), 3, 8, 10, 'The Turning', 'Something changed. Records are thin and contradictory.', '#C6C9CE', false),
  (gen_random_uuid(), 4, 11, 13, 'The Rebuilding', 'New rosters, new names, old wounds. The world adjusts.', '#C9B676', false),
  (gen_random_uuid(), 5, 14, 15, 'Now', 'The present. Ongoing threads, current status quo.', '#C9A227', true)
ON CONFLICT DO NOTHING;
