-- Who closed a thread, when, how the story ended, and where it goes on.
ALTER TABLE "threads" ADD COLUMN "lockedHow" TEXT, ADD COLUMN "lockedById" UUID, ADD COLUMN "lockedAt" TIMESTAMP(3), ADD COLUMN "ending" TEXT, ADD COLUMN "closing" TEXT, ADD COLUMN "nextId" UUID, ADD COLUMN "reopenedAt" TIMESTAMP(3);
CREATE INDEX "threads_nextId_idx" ON "threads"("nextId");
ALTER TABLE "threads" ADD CONSTRAINT "threads_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "threads" ADD CONSTRAINT "threads_nextId_fkey" FOREIGN KEY ("nextId") REFERENCES "threads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Which characters write in which thread.
CREATE TABLE "thread_participants" (
    "threadId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL,
    "lastPostAt" TIMESTAMP(3) NOT NULL,
    "lastById" UUID NOT NULL,
    "posts" INTEGER NOT NULL,
    "leftAt" TIMESTAMP(3),
    "nudgedAt" TIMESTAMP(3),

    CONSTRAINT "thread_participants_pkey" PRIMARY KEY ("threadId","characterId")
);
CREATE INDEX "thread_participants_characterId_leftAt_idx" ON "thread_participants"("characterId", "leftAt");
ALTER TABLE "thread_participants" ADD CONSTRAINT "thread_participants_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "thread_participants" ADD CONSTRAINT "thread_participants_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Counts one character's posts in one thread again. Posts are written in many places (the forum, Skeets, three kinds of
-- fights, moderation), so the database does this by itself, in the same transaction. Whoever has no post left is out.
CREATE FUNCTION thread_cast_count(t UUID, c UUID) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  n INTEGER; since TIMESTAMP(3); latest TIMESTAMP(3); writer UUID;
BEGIN
  -- One at a time. The count below then sees whatever the others have saved by now.
  PERFORM 1 FROM "thread_participants" WHERE "threadId" = t AND "characterId" = c FOR UPDATE;
  SELECT count(*), min("createdAt"), max("createdAt"), (array_agg("authorId" ORDER BY "createdAt" DESC, "id" DESC))[1] INTO n, since, latest, writer
    FROM "posts" WHERE "threadId" = t AND "characterId" = c AND "moderationStatus" = 'APPROVED';
  IF n = 0 THEN
    DELETE FROM "thread_participants" WHERE "threadId" = t AND "characterId" = c;
  ELSE
    INSERT INTO "thread_participants" ("threadId", "characterId", "joinedAt", "lastPostAt", "lastById", "posts") VALUES (t, c, since, latest, writer, n)
      ON CONFLICT ("threadId", "characterId") DO UPDATE SET "joinedAt" = since, "lastPostAt" = latest, "lastById" = writer, "posts" = n;
  END IF;
END $$;

CREATE FUNCTION thread_cast_follow() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Where it was before. Not while the whole thread or character is going: their rows go along with them.
  IF TG_OP <> 'INSERT' AND OLD."characterId" IS NOT NULL AND (TG_OP = 'DELETE' OR OLD."characterId" IS DISTINCT FROM NEW."characterId" OR OLD."threadId" <> NEW."threadId")
    AND EXISTS (SELECT 1 FROM "threads" WHERE "id" = OLD."threadId") AND EXISTS (SELECT 1 FROM "characters" WHERE "id" = OLD."characterId") THEN
    PERFORM thread_cast_count(OLD."threadId", OLD."characterId");
  END IF;
  IF TG_OP <> 'DELETE' AND NEW."characterId" IS NOT NULL THEN
    PERFORM thread_cast_count(NEW."threadId", NEW."characterId");
    -- Writing again brings somebody back.
    IF TG_OP = 'INSERT' AND NEW."moderationStatus" = 'APPROVED' THEN
      UPDATE "thread_participants" SET "leftAt" = NULL, "nudgedAt" = NULL WHERE "threadId" = NEW."threadId" AND "characterId" = NEW."characterId" AND ("leftAt" IS NOT NULL OR "nudgedAt" IS NOT NULL);
    END IF;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER "posts_cast_new" AFTER INSERT ON "posts" FOR EACH ROW WHEN (NEW."characterId" IS NOT NULL) EXECUTE FUNCTION thread_cast_follow();
CREATE TRIGGER "posts_cast_gone" AFTER DELETE ON "posts" FOR EACH ROW WHEN (OLD."characterId" IS NOT NULL) EXECUTE FUNCTION thread_cast_follow();
CREATE TRIGGER "posts_cast_moved" AFTER UPDATE OF "characterId", "threadId", "moderationStatus", "createdAt" ON "posts" FOR EACH ROW
  WHEN (OLD."characterId" IS DISTINCT FROM NEW."characterId" OR OLD."threadId" <> NEW."threadId" OR OLD."moderationStatus" <> NEW."moderationStatus" OR OLD."createdAt" <> NEW."createdAt") EXECUTE FUNCTION thread_cast_follow();

-- Everybody who has written so far.
INSERT INTO "thread_participants" ("threadId", "characterId", "joinedAt", "lastPostAt", "lastById", "posts")
  SELECT "threadId", "characterId", min("createdAt"), max("createdAt"), (array_agg("authorId" ORDER BY "createdAt" DESC, "id" DESC))[1], count(*)
  FROM "posts" WHERE "characterId" IS NOT NULL AND "moderationStatus" = 'APPROVED' GROUP BY 1, 2;

-- Threads that are locked already: by a moderator if the log says so, by themselves if it does not.
UPDATE "threads" t SET "lockedHow" = CASE WHEN a."action" = 'LOCK' THEN 'STAFF' ELSE 'QUIET' END, "lockedById" = CASE WHEN a."action" = 'LOCK' THEN a."moderatorId" END, "lockedAt" = CASE WHEN a."action" = 'LOCK' THEN a."createdAt" END
  FROM "threads" x LEFT JOIN LATERAL (SELECT * FROM "moderation_actions" m WHERE m."targetType" = 'THREAD' AND m."targetId" = x."id" AND m."action" IN ('LOCK', 'UNLOCK') ORDER BY m."createdAt" DESC LIMIT 1) a ON TRUE
  WHERE x."id" = t."id" AND t."locked";
