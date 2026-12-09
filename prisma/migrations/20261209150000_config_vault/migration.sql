ALTER TABLE "SavedConfig" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "SavedConfig" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "SavedConfig" ADD COLUMN "shareId" TEXT;
ALTER TABLE "SavedConfig" ADD COLUMN "sharedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "SavedConfig_shareId_key" ON "SavedConfig"("shareId");

CREATE TABLE "ConfigVersion" (
  "id" TEXT NOT NULL,
  "configId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConfigVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ConfigVersion_configId_version_key" ON "ConfigVersion"("configId", "version");
ALTER TABLE "ConfigVersion" ADD CONSTRAINT "ConfigVersion_configId_fkey" FOREIGN KEY ("configId") REFERENCES "SavedConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
