BEGIN;
ALTER TABLE "NameRewardMember" ADD COLUMN "completedCycles" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "NameRewardClaim" (
  "id" SERIAL PRIMARY KEY,
  "memberNumber" INTEGER NOT NULL REFERENCES "NameRewardMember"("number") ON DELETE CASCADE,
  "cycle" INTEGER NOT NULL CHECK ("cycle" >= 1),
  "earnedAt" TIMESTAMP(3) NOT NULL,
  "requestedAt" TIMESTAMP(3),
  "tradeUrlEnc" TEXT,
  "deliveredAt" TIMESTAMP(3),
  "offerId" TEXT UNIQUE,
  "skin" TEXT,
  "steamPriceCents" INTEGER,
  "priceDate" DATE,
  CHECK ("steamPriceCents" IS NULL OR "steamPriceCents" > 0),
  CHECK ("deliveredAt" IS NULL OR ("requestedAt" IS NOT NULL AND "offerId" IS NOT NULL AND "skin" IS NOT NULL AND "steamPriceCents" IS NOT NULL AND "priceDate" IS NOT NULL)),
  UNIQUE ("memberNumber", "cycle")
);
CREATE INDEX "NameRewardClaim_requestedAt_deliveredAt_idx" ON "NameRewardClaim"("requestedAt", "deliveredAt");
INSERT INTO "NameRewardClaim" ("memberNumber","cycle","earnedAt","requestedAt","tradeUrlEnc","deliveredAt","offerId","skin","steamPriceCents","priceDate")
SELECT "number",1,"earnedAt","requestedAt","tradeUrlEnc","deliveredAt","offerId","skin","steamPriceCents","priceDate"
FROM "NameRewardMember" WHERE "earnedAt" IS NOT NULL;
UPDATE "NameRewardMember" SET "completedCycles"=1, "progressMs"=0,
  "earnedAt"=NULL, "requestedAt"=NULL, "tradeUrlEnc"=NULL, "deliveredAt"=NULL,
  "offerId"=NULL, "skin"=NULL, "steamPriceCents"=NULL, "priceDate"=NULL,
  "nextCheckAt"=CASE WHEN "userId" IS NOT NULL THEN CURRENT_TIMESTAMP ELSE NULL END,
  "revision"="revision"+1 WHERE "earnedAt" IS NOT NULL;
COMMIT;
