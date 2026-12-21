CREATE TABLE "NewsLanguageReview" (
    "slug" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "draftHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "corrected" JSONB,
    "note" TEXT,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "NewsLanguageReview_pkey" PRIMARY KEY ("slug", "locale", "sourceHash", "draftHash")
);
CREATE INDEX "NewsLanguageReview_status_runAt_idx" ON "NewsLanguageReview"("status", "runAt");
