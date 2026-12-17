ALTER TABLE "User" ADD COLUMN "emailLogin" TEXT;
CREATE UNIQUE INDEX "User_emailLogin_key" ON "User"("emailLogin");
CREATE TABLE "EmailLoginCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "digest" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "EmailLoginCode_expiresAt_idx" ON "EmailLoginCode"("expiresAt");
