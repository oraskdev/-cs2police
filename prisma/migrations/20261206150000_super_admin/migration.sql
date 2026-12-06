ALTER TABLE "User"
  ADD COLUMN "recoveryCodeHashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "passwordChangedAt" TIMESTAMP(3),
  ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "PasswordReset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");
CREATE INDEX "PasswordReset_userId_idx" ON "PasswordReset"("userId");

-- At most one super-administrator can ever exist.
CREATE UNIQUE INDEX "User_single_super_admin" ON "User"("isSuperAdmin") WHERE "isSuperAdmin";

-- The super-administrator can never be deleted, suspended, anonymised or demoted, whatever code runs.
CREATE OR REPLACE FUNCTION protect_super_admin() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."isSuperAdmin" THEN RAISE EXCEPTION 'The super-administrator account is protected'; END IF;
    RETURN OLD;
  END IF;
  IF OLD."isSuperAdmin" AND (NEW."isSuperAdmin" IS NOT TRUE OR NEW."role" <> 'OWNER' OR NEW."state" <> 'ACTIVE' OR NEW."deletedAt" IS NOT NULL) THEN
    RAISE EXCEPTION 'The super-administrator account is protected';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_protect_super_admin BEFORE UPDATE OR DELETE ON "User"
FOR EACH ROW EXECUTE FUNCTION protect_super_admin();
