-- CreateTable
CREATE TABLE "drafts" (
    "userId" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "data" JSONB,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drafts_pkey" PRIMARY KEY ("userId","key")
);

-- CreateIndex
CREATE INDEX "drafts_savedAt_idx" ON "drafts"("savedAt");

-- AddForeignKey
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
