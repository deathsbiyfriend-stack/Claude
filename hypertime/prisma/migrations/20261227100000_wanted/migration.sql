-- CreateTable
CREATE TABLE "wanted_characters" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wanted_characters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wanted_characters_key_idx" ON "wanted_characters"("key");

-- CreateIndex
CREATE UNIQUE INDEX "wanted_characters_userId_key_key" ON "wanted_characters"("userId", "key");

-- AddForeignKey
ALTER TABLE "wanted_characters" ADD CONSTRAINT "wanted_characters_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
