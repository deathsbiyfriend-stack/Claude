-- Skins for the phone are cosmetics like any other. PostgreSQL wants a new kind to be saved before it is first used, so it has a file of its own.
ALTER TYPE "CosmeticType" ADD VALUE 'PHONE';
