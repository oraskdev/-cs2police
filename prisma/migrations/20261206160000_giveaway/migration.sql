-- CreateEnum
CREATE TYPE "GiveawayStatus" AS ENUM ('DRAFT', 'LIVE', 'CLOSED', 'DRAWN');

-- CreateTable
CREATE TABLE "Giveaway" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prizeText" TEXT NOT NULL,
    "winnersCount" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "GiveawayStatus" NOT NULL DEFAULT 'DRAFT',
    "bonusNameTag" TEXT NOT NULL DEFAULT 'CS2Police.com',
    "bonusTickets" INTEGER NOT NULL DEFAULT 5,
    "rulesExtra" TEXT,
    "drawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Giveaway_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GiveawayEntry" (
    "id" TEXT NOT NULL,
    "giveawayId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emailEnc" TEXT NOT NULL,
    "tradeUrlEnc" TEXT NOT NULL,
    "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
    "bonusTickets" INTEGER NOT NULL DEFAULT 0,
    "bonusCheckedAt" TIMESTAMP(3),
    "personaAtEntry" TEXT NOT NULL,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disqualifiedAt" TIMESTAMP(3),
    "disqualifiedReason" TEXT,
    "wonAt" TIMESTAMP(3),
    "winnerRank" INTEGER,
    "deliveredAt" TIMESTAMP(3),
    "deliveryNote" TEXT,

    CONSTRAINT "GiveawayEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Giveaway_slug_key" ON "Giveaway"("slug");

-- CreateIndex
CREATE INDEX "Giveaway_status_endsAt_idx" ON "Giveaway"("status", "endsAt");

-- CreateIndex
CREATE INDEX "GiveawayEntry_giveawayId_createdAt_idx" ON "GiveawayEntry"("giveawayId", "createdAt");

-- CreateIndex
CREATE INDEX "GiveawayEntry_giveawayId_ipHash_idx" ON "GiveawayEntry"("giveawayId", "ipHash");

-- CreateIndex
CREATE INDEX "GiveawayEntry_userId_idx" ON "GiveawayEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GiveawayEntry_giveawayId_userId_key" ON "GiveawayEntry"("giveawayId", "userId");

-- AddForeignKey
ALTER TABLE "GiveawayEntry" ADD CONSTRAINT "GiveawayEntry_giveawayId_fkey" FOREIGN KEY ("giveawayId") REFERENCES "Giveaway"("id") ON DELETE CASCADE ON UPDATE CASCADE;
