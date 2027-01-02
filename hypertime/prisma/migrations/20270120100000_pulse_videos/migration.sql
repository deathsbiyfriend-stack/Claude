-- Videos on Pulse. A video is a picture that moves: the row holds its cover, and either a clip of our own or one on YouTube.
ALTER TABLE "pulse_images" ADD COLUMN "clip" TEXT, ADD COLUMN "youtube" TEXT, ADD COLUMN "seconds" INTEGER;

-- What is behind the words of a story, and what they are written in.
ALTER TABLE "pulse_statuses" ADD COLUMN "ground" TEXT, ADD COLUMN "font" TEXT;

-- Answering a story is a message that remembers which one it was about.
ALTER TABLE "phone_messages" ADD COLUMN "toStory" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "statusId" UUID;
CREATE INDEX "phone_messages_statusId_idx" ON "phone_messages"("statusId");
ALTER TABLE "phone_messages" ADD CONSTRAINT "phone_messages_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "pulse_statuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Comments under comments. Whoever takes away a comment that has answers leaves a gap behind, and not the answers.
ALTER TABLE "pulse_comments" ADD COLUMN "parentId" UUID, ADD COLUMN "answersId" UUID, ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "pulse_comments_parentId_createdAt_idx" ON "pulse_comments"("parentId", "createdAt");
CREATE INDEX "pulse_comments_answersId_idx" ON "pulse_comments"("answersId");
ALTER TABLE "pulse_comments" ADD CONSTRAINT "pulse_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "pulse_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pulse_comments" ADD CONSTRAINT "pulse_comments_answersId_fkey" FOREIGN KEY ("answersId") REFERENCES "pulse_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Clips are read a piece at a time. Kept as they are, without packing them again, a piece can be read without the rest.
ALTER TABLE "uploads" ALTER COLUMN "data" SET STORAGE EXTERNAL;
