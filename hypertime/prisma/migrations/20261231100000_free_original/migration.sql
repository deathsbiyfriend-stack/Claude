-- Everyone has room for one original character for free. This marks the ones that were paid for with a token instead.
ALTER TABLE "characters" ADD COLUMN "tokenSpent" BOOLEAN NOT NULL DEFAULT false;

-- Every original from before this used a token, so their players still have the free place.
UPDATE "characters" SET "tokenSpent" = true WHERE "kind" = 'ORIGINAL';

-- Only if an admin has not reworded it.
UPDATE "shop_items" SET "description" = 'Everyone has room for one original character for free. A token lets you apply with another, and is spent when you send the sheet in.'
WHERE "sku" = 'oc-token' AND "description" = 'Lets you apply with one original character. It is spent when you send the sheet in.';
