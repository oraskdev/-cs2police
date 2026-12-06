-- Isolated sandbox: no external reporting or real-player data.
CREATE TABLE "ReportConsentPilot" (
  "ownerId" TEXT NOT NULL,
  "fixture" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "signed" JSONB NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'ISSUED',
  "issuedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "ReportConsentPilot_pkey" PRIMARY KEY ("ownerId", "fixture"),
  CONSTRAINT "ReportConsentPilot_state_check" CHECK ("state" IN ('ISSUED','CONSUMED','REVOKED'))
);
CREATE UNIQUE INDEX "ReportConsentPilot_reference_key" ON "ReportConsentPilot"("reference");
