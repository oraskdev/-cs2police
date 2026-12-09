CREATE TABLE "MatchRecord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "playedAt" TIMESTAMP(3) NOT NULL,
  "map" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'premier',
  "result" TEXT NOT NULL,
  "roundsWon" INTEGER NOT NULL,
  "roundsLost" INTEGER NOT NULL,
  "kills" INTEGER NOT NULL,
  "deaths" INTEGER NOT NULL,
  "assists" INTEGER NOT NULL DEFAULT 0,
  "damage" INTEGER,
  "kastRounds" INTEGER,
  "headshots" INTEGER,
  "mistakes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "notes" TEXT,
  "source" TEXT NOT NULL DEFAULT 'manual',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MatchRecord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MatchRecord_userId_playedAt_idx" ON "MatchRecord"("userId", "playedAt");

CREATE TABLE "CoachMessage" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "inputTokens" INTEGER NOT NULL DEFAULT 0,
  "outputTokens" INTEGER NOT NULL DEFAULT 0,
  "costMicros" INTEGER NOT NULL DEFAULT 0,
  "cached" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoachMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CoachMessage_userId_createdAt_idx" ON "CoachMessage"("userId", "createdAt");
CREATE INDEX "CoachMessage_createdAt_idx" ON "CoachMessage"("createdAt");

CREATE TABLE "CoachCache" (
  "key" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoachCache_pkey" PRIMARY KEY ("key")
);
