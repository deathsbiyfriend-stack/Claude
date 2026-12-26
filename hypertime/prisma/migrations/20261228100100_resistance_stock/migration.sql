-- Forums that are already running only get new stock from a migration, because the seed is for empty ones.
-- Separate from the migration that adds the item type, which Postgres will not use in the same transaction.
INSERT INTO "shop_items" ("id", "sku", "name", "description", "type", "cost", "value") VALUES
  (gen_random_uuid(), 'resistance-minor', 'Second resistance', 'One approved character takes a quarter less from one more damage type.', 'RESISTANCE', 200, 1),
  (gen_random_uuid(), 'resistance-major', 'Major resistance', 'Raises a character’s only resistance, so that damage type does half as much to them.', 'RESISTANCE', 600, 2)
ON CONFLICT ("sku") DO NOTHING;
