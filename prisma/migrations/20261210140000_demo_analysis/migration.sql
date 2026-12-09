-- CreateTable
CREATE TABLE "DemoAnalysis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "compression" TEXT NOT NULL DEFAULT 'none',
    "tmpPath" TEXT,
    "fileModifiedAt" TIMESTAMP(3),
    "map" TEXT,
    "rounds" INTEGER,
    "scoreOwn" INTEGER,
    "scoreOpp" INTEGER,
    "ownFound" BOOLEAN NOT NULL DEFAULT false,
    "result" JSONB,
    "parseMs" INTEGER,
    "matchRecordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "DemoAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DemoAnalysis_userId_createdAt_idx" ON "DemoAnalysis"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "DemoAnalysis_status_createdAt_idx" ON "DemoAnalysis"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "DemoAnalysis" ADD CONSTRAINT "DemoAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

