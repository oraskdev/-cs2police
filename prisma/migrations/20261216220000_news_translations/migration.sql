CREATE TABLE "NewsTranslation" (
  "slug" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "sourceHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "title" TEXT,
  "description" TEXT,
  "body" TEXT,
  "lastError" TEXT,
  "readyAt" TIMESTAMP(3),
  CONSTRAINT "NewsTranslation_pkey" PRIMARY KEY ("slug","locale")
);
CREATE INDEX "NewsTranslation_status_runAt_idx" ON "NewsTranslation"("status","runAt");
