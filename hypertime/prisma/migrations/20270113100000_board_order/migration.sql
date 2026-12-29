-- Admins can move boards up and down now, so the numbers have to say what the page shows. Until now a new board got the
-- last number, and the page put it under its heading, with the out-of-character boards after everything else.
UPDATE "boards" SET "order" = placed.place * 10
FROM (
  SELECT id, row_number() OVER (ORDER BY outside, first, section, "order", "createdAt") AS place
  FROM (
    SELECT id, section, "order", "createdAt",
      NOT bool_or("inCharacter") OVER (PARTITION BY section) AS outside,
      min("order") OVER (PARTITION BY section) AS first
    FROM "boards"
  ) AS grouped
) AS placed
WHERE placed.id = "boards".id;
