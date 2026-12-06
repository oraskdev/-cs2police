-- AlterTable
ALTER TABLE "InventoryLeaderboardEntry" ALTER COLUMN "userId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "InventoryCrawlQueue" (
    "steamId" TEXT NOT NULL,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "discoveredFrom" TEXT,
    "seed" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryCrawlQueue_pkey" PRIMARY KEY ("steamId")
);

-- CreateTable
CREATE TABLE "InventoryExclusion" (
    "steamId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'staff',
    "by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryExclusion_pkey" PRIMARY KEY ("steamId")
);

-- CreateIndex
CREATE INDEX "InventoryCrawlQueue_status_depth_createdAt_idx" ON "InventoryCrawlQueue"("status", "depth", "createdAt");
