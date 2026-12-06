-- CreateTable
CREATE TABLE "ItemPrice" (
    "marketHashName" TEXT NOT NULL,
    "suggestedUsdCents" INTEGER,
    "minUsdCents" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "itemPage" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemPrice_pkey" PRIMARY KEY ("marketHashName")
);

-- CreateTable
CREATE TABLE "InventorySnapshot" (
    "steamId" TEXT NOT NULL,
    "totalUsdCents" INTEGER NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "pricedCount" INTEGER NOT NULL,
    "unpricedCount" INTEGER NOT NULL,
    "nonMarketableCount" INTEGER NOT NULL,
    "topItems" JSONB NOT NULL,
    "byType" JSONB NOT NULL,
    "items" JSONB NOT NULL DEFAULT '[]',
    "truncated" BOOLEAN NOT NULL DEFAULT false,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "priceAsOf" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventorySnapshot_pkey" PRIMARY KEY ("steamId")
);

-- CreateTable
CREATE TABLE "InventoryLeaderboardEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "steamId" TEXT NOT NULL,
    "personaName" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "country" TEXT,
    "totalUsdCents" INTEGER NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "hiddenReason" TEXT,

    CONSTRAINT "InventoryLeaderboardEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ItemPrice_updatedAt_idx" ON "ItemPrice"("updatedAt");

-- CreateIndex
CREATE INDEX "InventorySnapshot_fetchedAt_idx" ON "InventorySnapshot"("fetchedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLeaderboardEntry_userId_key" ON "InventoryLeaderboardEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLeaderboardEntry_steamId_key" ON "InventoryLeaderboardEntry"("steamId");

-- CreateIndex
CREATE INDEX "InventoryLeaderboardEntry_country_totalUsdCents_idx" ON "InventoryLeaderboardEntry"("country", "totalUsdCents" DESC);

-- CreateIndex
CREATE INDEX "InventoryLeaderboardEntry_hiddenAt_totalUsdCents_idx" ON "InventoryLeaderboardEntry"("hiddenAt", "totalUsdCents" DESC);
