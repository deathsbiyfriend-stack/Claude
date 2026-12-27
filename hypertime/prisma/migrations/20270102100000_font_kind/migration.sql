-- On its own, because Postgres cannot use a new value in the same transaction that adds it.
ALTER TYPE "CosmeticType" ADD VALUE IF NOT EXISTS 'FONT';
