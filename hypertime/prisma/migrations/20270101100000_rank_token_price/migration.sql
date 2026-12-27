-- Writing earns coins now, so a new rank costs more. Only if an admin has not set a price of their own.
UPDATE "shop_items" SET "cost" = 500 WHERE "sku" = 'rank-token' AND "cost" = 300;
