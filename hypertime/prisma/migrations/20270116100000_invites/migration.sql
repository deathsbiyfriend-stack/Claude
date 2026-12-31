-- Who joined the Discord server with whose link, and the links Skeets made for people.
CREATE TABLE "discord_invites" (
    "memberId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "inviterId" TEXT,
    "code" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL,
    "coins" INTEGER NOT NULL DEFAULT 0,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discord_invites_pkey" PRIMARY KEY ("memberId")
);

CREATE TABLE "discord_invite_links" (
    "discordId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discord_invite_links_pkey" PRIMARY KEY ("discordId")
);

CREATE INDEX "discord_invites_inviterId_paidAt_idx" ON "discord_invites"("inviterId", "paidAt");
CREATE UNIQUE INDEX "discord_invite_links_code_key" ON "discord_invite_links"("code");
