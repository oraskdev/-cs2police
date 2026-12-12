CREATE TABLE "OutreachLead" (
  "domain" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OutreachLead_pkey" PRIMARY KEY ("domain")
);
