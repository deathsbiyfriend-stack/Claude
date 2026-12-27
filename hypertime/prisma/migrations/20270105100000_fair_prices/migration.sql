-- Writing pays 5 for every 100 characters now, up from 2. These are the prices that go with it.
-- Each line only touches an item that still has its old price or words, so anything an admin changed is left alone.
UPDATE "shop_items" SET "cost" = 640 WHERE "sku" = 'rank-token' AND "cost" = 500;
UPDATE "shop_items" SET "cost" = 40 WHERE "sku" = 'attribute-5' AND "cost" = 75;
UPDATE "shop_items" SET "cost" = 400 WHERE "sku" = 'resistance-minor' AND "cost" = 200;
UPDATE "shop_items" SET "cost" = 1000 WHERE "sku" = 'resistance-major' AND "cost" = 600;
UPDATE "shop_items" SET "cost" = 40 WHERE "sku" = 'health-pack' AND "cost" = 25;
UPDATE "shop_items" SET "cost" = 100 WHERE "sku" = 'lazarus-vial' AND "cost" = 60;
UPDATE "shop_items" SET "cost" = 250 WHERE "sku" = 'oc-token' AND "cost" = 100;
UPDATE "shop_items" SET "cost" = 600 WHERE "sku" = 'canon-slot' AND "cost" = 250;
UPDATE "shop_items" SET "cost" = 250 WHERE "cosmeticType" = 'SCENE' AND "cost" = 150;

UPDATE "shop_items" SET "description" = 'Moves one character up to the next rank, straight away. Everything they trained comes with them, and the new points follow the shape of their build.'
WHERE "sku" = 'rank-token' AND "description" = 'Raises one character to the first point of their next rank. The new points follow the shape of their build.';
UPDATE "shop_items" SET "description" = 'Adds 5 to one attribute, straight away. You choose which. It makes a character stronger within their rank.'
WHERE "sku" = 'attribute-5' AND "description" = 'Adds 5 to one attribute of an approved character, straight away.';
