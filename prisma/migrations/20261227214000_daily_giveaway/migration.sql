ALTER TABLE "GiveawayEntry" ADD COLUMN "dailyTickets" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "dailyClaimedAt" TIMESTAMP(3);
CREATE TABLE "GiveawayMail" (
  "id" TEXT PRIMARY KEY,
  "entryId" TEXT NOT NULL REFERENCES "GiveawayEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "campaign" TEXT NOT NULL, "recipientHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "nextAttempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "sentAt" TIMESTAMP(3), "clickedAt" TIMESTAMP(3), "unsubscribedAt" TIMESTAMP(3), "stoppedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "GiveawayMail_campaign_entryId_key" ON "GiveawayMail"("campaign","entryId");
CREATE UNIQUE INDEX "GiveawayMail_campaign_recipientHash_key" ON "GiveawayMail"("campaign","recipientHash");
CREATE INDEX "GiveawayMail_entryId_idx" ON "GiveawayMail"("entryId");
