CREATE TABLE "PredictionRead" (
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "matchId" TEXT NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "forecast" JSONB NOT NULL,
  PRIMARY KEY ("userId", "matchId")
);
CREATE INDEX "PredictionRead_userId_openedAt_idx" ON "PredictionRead" ("userId", "openedAt");
