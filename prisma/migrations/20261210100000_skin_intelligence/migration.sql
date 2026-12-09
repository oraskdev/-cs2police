-- AlterTable
ALTER TABLE "ItemPrice" ADD COLUMN     "medianUsdCents" INTEGER;

-- CreateTable
CREATE TABLE "PriceSnapshot" (
    "marketHashName" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'skinport',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "minUsdCents" INTEGER,
    "suggestedUsdCents" INTEGER,
    "medianUsdCents" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceSnapshot_pkey" PRIMARY KEY ("marketHashName","day","source")
);

-- CreateTable
CREATE TABLE "InventoryValuePoint" (
    "id" TEXT NOT NULL,
    "steamId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalUsdCents" INTEGER NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "pricedCount" INTEGER NOT NULL,
    "unpricedCount" INTEGER NOT NULL,
    "nonMarketableCount" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "priceAsOf" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryValuePoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkinCatalogItem" (
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "marketBase" TEXT NOT NULL,
    "weapon" TEXT,
    "finish" TEXT,
    "category" TEXT,
    "rarity" TEXT,
    "rarityColor" TEXT,
    "minFloat" DOUBLE PRECISION,
    "maxFloat" DOUBLE PRECISION,
    "stattrak" BOOLEAN NOT NULL DEFAULT false,
    "souvenir" BOOLEAN NOT NULL DEFAULT false,
    "wears" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "collections" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "crates" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "phases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tournament" TEXT,
    "stickerType" TEXT,
    "effect" TEXT,
    "image" TEXT,
    "paintIndex" INTEGER,
    "defIndex" INTEGER,
    "datasetVersion" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkinCatalogItem_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "SkinListItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "marketHashName" TEXT NOT NULL,
    "targetUsdCents" INTEGER,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkinListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioHolding" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "marketHashName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitCostUsdCents" INTEGER NOT NULL,
    "acquiredAt" TIMESTAMP(3),
    "soldAt" TIMESTAMP(3),
    "saleUnitUsdCents" INTEGER,
    "saleFeesUsdCents" INTEGER,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioHolding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceAlert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "marketHashName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "thresholdUsdCents" INTEGER,
    "pct" DOUBLE PRECISION,
    "window" TEXT,
    "direction" TEXT,
    "listItemId" TEXT,
    "email" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "armed" BOOLEAN NOT NULL DEFAULT true,
    "lastFiredAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "lastValueCents" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceSnapshot_day_idx" ON "PriceSnapshot"("day");

-- CreateIndex
CREATE INDEX "InventoryValuePoint_steamId_at_idx" ON "InventoryValuePoint"("steamId", "at");

-- CreateIndex
CREATE INDEX "InventoryValuePoint_at_idx" ON "InventoryValuePoint"("at");

-- CreateIndex
CREATE INDEX "SkinCatalogItem_kind_name_idx" ON "SkinCatalogItem"("kind", "name");

-- CreateIndex
CREATE INDEX "SkinCatalogItem_kind_rarity_idx" ON "SkinCatalogItem"("kind", "rarity");

-- CreateIndex
CREATE INDEX "SkinCatalogItem_kind_weapon_idx" ON "SkinCatalogItem"("kind", "weapon");

-- CreateIndex
CREATE INDEX "SkinListItem_userId_kind_idx" ON "SkinListItem"("userId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "SkinListItem_userId_kind_marketHashName_key" ON "SkinListItem"("userId", "kind", "marketHashName");

-- CreateIndex
CREATE INDEX "PortfolioHolding_userId_createdAt_idx" ON "PortfolioHolding"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceAlert_userId_idx" ON "PriceAlert"("userId");

-- CreateIndex
CREATE INDEX "PriceAlert_active_marketHashName_idx" ON "PriceAlert"("active", "marketHashName");

-- AddForeignKey
ALTER TABLE "SkinListItem" ADD CONSTRAINT "SkinListItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioHolding" ADD CONSTRAINT "PortfolioHolding_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceAlert" ADD CONSTRAINT "PriceAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceAlert" ADD CONSTRAINT "PriceAlert_listItemId_fkey" FOREIGN KEY ("listItemId") REFERENCES "SkinListItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

