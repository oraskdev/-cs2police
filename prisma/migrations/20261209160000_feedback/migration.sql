-- Additive: community feedback (moderated feature suggestions, votes, tool ratings, optional usefulness survey).
-- Nothing is seeded: every row comes from a real signed-in user.

-- CreateTable
CREATE TABLE "FeedbackItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "toolSlug" TEXT,
    "voteCount" INTEGER NOT NULL DEFAULT 0,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "staffNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackVote" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolRating" (
    "id" TEXT NOT NULL,
    "toolSlug" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ToolRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyResponse" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "context" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeedbackItem_status_voteCount_idx" ON "FeedbackItem"("status", "voteCount");

-- CreateIndex
CREATE INDEX "FeedbackItem_userId_idx" ON "FeedbackItem"("userId");

-- CreateIndex
CREATE INDEX "FeedbackVote_userId_idx" ON "FeedbackVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackVote_itemId_userId_key" ON "FeedbackVote"("itemId", "userId");

-- CreateIndex
CREATE INDEX "ToolRating_toolSlug_idx" ON "ToolRating"("toolSlug");

-- CreateIndex
CREATE INDEX "ToolRating_userId_idx" ON "ToolRating"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ToolRating_toolSlug_userId_key" ON "ToolRating"("toolSlug", "userId");

-- CreateIndex
CREATE INDEX "SurveyResponse_context_createdAt_idx" ON "SurveyResponse"("context", "createdAt");

-- CreateIndex
CREATE INDEX "SurveyResponse_userId_idx" ON "SurveyResponse"("userId");

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackVote" ADD CONSTRAINT "FeedbackVote_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "FeedbackItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackVote" ADD CONSTRAINT "FeedbackVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolRating" ADD CONSTRAINT "ToolRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Integrity guards in the database itself.
ALTER TABLE "ToolRating" ADD CONSTRAINT "ToolRating_stars_check" CHECK ("stars" BETWEEN 1 AND 5);
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_score_check" CHECK ("score" BETWEEN 1 AND 5);
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_status_check" CHECK ("status" IN ('pending', 'approved', 'planned', 'in_progress', 'shipped', 'declined', 'spam'));
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_voteCount_check" CHECK ("voteCount" >= 0);
