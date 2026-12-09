-- Index coverage autopilot (additive only).

-- CreateTable
CREATE TABLE "SeoCoverageSnapshot" (
    "day" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "inspected" INTEGER NOT NULL,
    "indexed" INTEGER NOT NULL,
    "counts" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoCoverageSnapshot_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "SeoCoverageLog" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL DEFAULT true,
    "count" INTEGER NOT NULL DEFAULT 0,
    "detail" TEXT NOT NULL,

    CONSTRAINT "SeoCoverageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoCoverageLog_at_idx" ON "SeoCoverageLog"("at");
