-- CreateTable
CREATE TABLE "SeoUrlStatus" (
    "url" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "inSitemap" BOOLEAN NOT NULL DEFAULT true,
    "important" BOOLEAN NOT NULL DEFAULT false,
    "verdict" TEXT,
    "coverageState" TEXT,
    "indexingState" TEXT,
    "robotsTxtState" TEXT,
    "pageFetchState" TEXT,
    "googleCanonical" TEXT,
    "userCanonical" TEXT,
    "lastCrawlAt" TIMESTAMP(3),
    "inspectedAt" TIMESTAMP(3),
    "inspectError" TEXT,
    "httpStatus" INTEGER,
    "title" TEXT,
    "description" TEXT,
    "h1Count" INTEGER,
    "noindex" BOOLEAN,
    "canonical" TEXT,
    "auditedAt" TIMESTAMP(3),
    "indexNowAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoUrlStatus_pkey" PRIMARY KEY ("url")
);

-- CreateTable
CREATE TABLE "SeoAction" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "data" JSONB,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SeoAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoUrlStatus_inspectedAt_idx" ON "SeoUrlStatus"("inspectedAt");

-- CreateIndex
CREATE INDEX "SeoUrlStatus_verdict_idx" ON "SeoUrlStatus"("verdict");

-- CreateIndex
CREATE UNIQUE INDEX "SeoAction_key_key" ON "SeoAction"("key");

-- CreateIndex
CREATE INDEX "SeoAction_status_severity_idx" ON "SeoAction"("status", "severity");

