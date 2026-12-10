ALTER TABLE "Ticket" ADD COLUMN "receivedEmailId" TEXT;
CREATE UNIQUE INDEX "Ticket_receivedEmailId_key" ON "Ticket"("receivedEmailId");
