-- Widgets (embeddable tools for third-party sites) and developer API keys.
-- Additive only: three new tables, no change to existing ones.

CREATE TABLE "Widget" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "toolSlug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "siteDomain" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabledAt" TIMESTAMP(3),
    "disabledReason" TEXT,

    CONSTRAINT "Widget_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WidgetLoad" (
    "widgetId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "refHost" TEXT NOT NULL DEFAULT '',
    "loads" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WidgetLoad_pkey" PRIMARY KEY ("widgetId","day","refHost")
);

CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "requestsTotal" INTEGER NOT NULL DEFAULT 0,
    "requestsDay" TEXT NOT NULL DEFAULT '',
    "requestsToday" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Widget_publicId_key" ON "Widget"("publicId");
CREATE INDEX "Widget_userId_createdAt_idx" ON "Widget"("userId", "createdAt");
CREATE INDEX "Widget_toolSlug_idx" ON "Widget"("toolSlug");

CREATE INDEX "WidgetLoad_day_idx" ON "WidgetLoad"("day");
CREATE INDEX "WidgetLoad_refHost_day_idx" ON "WidgetLoad"("refHost", "day");

CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE INDEX "ApiKey_userId_createdAt_idx" ON "ApiKey"("userId", "createdAt");

ALTER TABLE "WidgetLoad" ADD CONSTRAINT "WidgetLoad_widgetId_fkey" FOREIGN KEY ("widgetId") REFERENCES "Widget"("id") ON DELETE CASCADE ON UPDATE CASCADE;
