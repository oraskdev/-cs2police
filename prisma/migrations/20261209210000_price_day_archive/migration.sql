-- CreateTable
CREATE TABLE "PriceDayArchive" (
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'skinport',
    "itemCount" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceDayArchive_pkey" PRIMARY KEY ("day","source")
);

