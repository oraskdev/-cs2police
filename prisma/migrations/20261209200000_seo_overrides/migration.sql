-- AlterTable
ALTER TABLE "SeoUrlStatus" ADD COLUMN     "links" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "SeoOverride" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "prevTitle" TEXT,
    "prevDescription" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "source" TEXT NOT NULL,
    "actionId" TEXT,
    "baseline" JSONB,
    "evaluation" JSONB,
    "reason" TEXT,
    "createdBy" TEXT,
    "appliedAt" TIMESTAMP(3),
    "liveAt" TIMESTAMP(3),
    "evaluateAfter" TIMESTAMP(3),
    "rolledBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoOverride_path_status_idx" ON "SeoOverride"("path", "status");

-- CreateIndex
CREATE INDEX "SeoOverride_status_idx" ON "SeoOverride"("status");

