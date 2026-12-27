-- Characters who are too big to compare keep their stats, and have no place in the ranking.
ALTER TABLE "characters" ADD COLUMN "unranked" BOOLEAN NOT NULL DEFAULT false;
