-- A gift of 300 coins for everybody who has an account now. The key makes sure that nobody is paid twice.
WITH gift AS (
  INSERT INTO "coin_transactions" ("id", "userId", "amount", "reason", "dedupeKey")
  SELECT gen_random_uuid(), "id", 300, 'A gift for everybody', 'gift:2027-01:' || "id" FROM "users"
  ON CONFLICT ("dedupeKey") DO NOTHING
  RETURNING "userId", "amount"
), paid AS (
  UPDATE "users" SET "coins" = "coins" + gift."amount" FROM gift WHERE "users"."id" = gift."userId"
)
-- It shows on the site. Skeets does not send it on, so that Discord does not take it for spam.
INSERT INTO "notifications" ("id", "userId", "type", "title", "body", "href", "relayedAt")
SELECT gen_random_uuid(), "userId", 'COINS', 'You were given ' || "amount" || ' coins', 'A gift for everybody on Hypertime.', '/shop', CURRENT_TIMESTAMP FROM gift;
