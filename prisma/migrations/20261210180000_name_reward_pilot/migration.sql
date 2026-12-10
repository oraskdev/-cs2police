CREATE TABLE "NameRewardProgram" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "open" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "NameRewardProgram" ("id") VALUES (1);

CREATE TABLE "NameRewardMember" (
  "number" SERIAL PRIMARY KEY,
  "skin" TEXT CHECK (length(trim("skin")) BETWEEN 1 AND 160),
  "userId" TEXT UNIQUE REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "accountKey" TEXT UNIQUE NOT NULL,
  "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "progressMs" INTEGER NOT NULL DEFAULT 0 CHECK ("progressMs" BETWEEN 0 AND 604800000),
  "observation" TEXT NOT NULL CHECK ("observation" IN ('match','missing','unknown')),
  "checkedAt" TIMESTAMP(3) NOT NULL,
  "nextCheckAt" TIMESTAMP(3),
  "earnedAt" TIMESTAMP(3),
  "requestedAt" TIMESTAMP(3),
  "tradeUrlEnc" TEXT,
  "deliveredAt" TIMESTAMP(3),
  "offerId" TEXT UNIQUE,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "steamPriceCents" INTEGER CHECK ("steamPriceCents" > 0),
  "priceDate" DATE,
  CHECK (("earnedAt" IS NOT NULL) = ("progressMs" = 604800000)),
  CHECK ("requestedAt" IS NULL OR "earnedAt" IS NOT NULL),
  CHECK ("deliveredAt" IS NULL OR ("requestedAt" IS NOT NULL AND "offerId" IS NOT NULL AND "skin" IS NOT NULL AND "steamPriceCents" IS NOT NULL AND "priceDate" IS NOT NULL))
);
CREATE INDEX "NameRewardMember_nextCheckAt_idx" ON "NameRewardMember"("nextCheckAt");
