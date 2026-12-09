-- CreateTable
CREATE TABLE "LibraryConfig" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceConfigId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "commandSetHash" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "hasCrosshair" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "findings" JSONB NOT NULL DEFAULT '[]',
    "moderationReason" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "ratingSum" INTEGER NOT NULL DEFAULT 0,
    "favoriteCount" INTEGER NOT NULL DEFAULT 0,
    "copyCount" INTEGER NOT NULL DEFAULT 0,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryRating" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryFavorite" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryFavorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryReport" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "userId" TEXT,
    "reason" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareCard" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ref" TEXT,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ShareCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LibraryConfig_slug_key" ON "LibraryConfig"("slug");

-- CreateIndex
CREATE INDEX "LibraryConfig_status_type_idx" ON "LibraryConfig"("status", "type");

-- CreateIndex
CREATE INDEX "LibraryConfig_textHash_idx" ON "LibraryConfig"("textHash");

-- CreateIndex
CREATE INDEX "LibraryConfig_commandSetHash_idx" ON "LibraryConfig"("commandSetHash");

-- CreateIndex
CREATE INDEX "LibraryConfig_userId_idx" ON "LibraryConfig"("userId");

-- CreateIndex
CREATE INDEX "LibraryRating_userId_idx" ON "LibraryRating"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryRating_configId_userId_key" ON "LibraryRating"("configId", "userId");

-- CreateIndex
CREATE INDEX "LibraryFavorite_userId_idx" ON "LibraryFavorite"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryFavorite_configId_userId_key" ON "LibraryFavorite"("configId", "userId");

-- CreateIndex
CREATE INDEX "LibraryReport_status_createdAt_idx" ON "LibraryReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LibraryReport_configId_idx" ON "LibraryReport"("configId");

-- CreateIndex
CREATE INDEX "LibraryReport_userId_idx" ON "LibraryReport"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ShareCard_token_key" ON "ShareCard"("token");

-- CreateIndex
CREATE INDEX "ShareCard_userId_createdAt_idx" ON "ShareCard"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "LibraryConfig" ADD CONSTRAINT "LibraryConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryRating" ADD CONSTRAINT "LibraryRating_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LibraryConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryRating" ADD CONSTRAINT "LibraryRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFavorite" ADD CONSTRAINT "LibraryFavorite_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LibraryConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFavorite" ADD CONSTRAINT "LibraryFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryReport" ADD CONSTRAINT "LibraryReport_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LibraryConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareCard" ADD CONSTRAINT "ShareCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

