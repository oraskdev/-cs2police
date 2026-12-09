-- CreateTable
CREATE TABLE "EsportsTournament" (
    "id" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leagueName" TEXT,
    "leagueSlug" TEXT,
    "serieName" TEXT,
    "tier" TEXT,
    "prizepool" TEXT,
    "region" TEXT,
    "country" TEXT,
    "eventType" TEXT,
    "beginAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "winnerId" INTEGER,
    "teams" JSONB NOT NULL DEFAULT '[]',
    "modifiedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EsportsTournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EsportsMatch" (
    "id" INTEGER NOT NULL,
    "slug" TEXT,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "beginAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "numberOfGames" INTEGER,
    "matchType" TEXT,
    "tournamentId" INTEGER,
    "tournamentSlug" TEXT,
    "tournamentName" TEXT,
    "leagueName" TEXT,
    "serieName" TEXT,
    "tier" TEXT,
    "opponents" JSONB NOT NULL DEFAULT '[]',
    "results" JSONB NOT NULL DEFAULT '[]',
    "winnerId" INTEGER,
    "forfeit" BOOLEAN NOT NULL DEFAULT false,
    "draw" BOOLEAN NOT NULL DEFAULT false,
    "streams" JSONB NOT NULL DEFAULT '[]',
    "teamIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "modifiedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EsportsMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EsportsTeam" (
    "id" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "acronym" TEXT,
    "location" TEXT,
    "imageUrl" TEXT,
    "players" JSONB NOT NULL DEFAULT '[]',
    "modifiedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EsportsTeam_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EsportsTournament_slug_key" ON "EsportsTournament"("slug");

-- CreateIndex
CREATE INDEX "EsportsTournament_beginAt_idx" ON "EsportsTournament"("beginAt");

-- CreateIndex
CREATE INDEX "EsportsTournament_endAt_idx" ON "EsportsTournament"("endAt");

-- CreateIndex
CREATE INDEX "EsportsMatch_status_scheduledAt_idx" ON "EsportsMatch"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "EsportsMatch_scheduledAt_idx" ON "EsportsMatch"("scheduledAt");

-- CreateIndex
CREATE INDEX "EsportsMatch_tournamentId_idx" ON "EsportsMatch"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "EsportsTeam_slug_key" ON "EsportsTeam"("slug");

