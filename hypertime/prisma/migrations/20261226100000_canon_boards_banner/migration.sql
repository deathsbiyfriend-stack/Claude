-- AlterEnum
ALTER TYPE "ItemType" ADD VALUE 'CANON_SLOT';
ALTER TYPE "ItemType" ADD VALUE 'OC_TOKEN';

-- CreateEnum
CREATE TYPE "CharacterKind" AS ENUM ('CANON', 'ORIGINAL');

-- AlterTable
ALTER TABLE "characters" ADD COLUMN     "kind" "CharacterKind" NOT NULL DEFAULT 'CANON';

-- AlterTable
ALTER TABLE "inventory" ADD COLUMN     "art" TEXT;

-- CreateTable
CREATE TABLE "boards" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "art" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "inCharacter" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "boards_slug_key" ON "boards"("slug");

-- CreateIndex
CREATE INDEX "boards_order_idx" ON "boards"("order");
