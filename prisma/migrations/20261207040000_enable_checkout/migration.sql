-- Owner asked for live NowPayments checkout on Mass Report.
INSERT INTO "Setting" ("key", "value", "updatedAt")
VALUES ('flag.premium_checkout', 'true'::jsonb, NOW())
ON CONFLICT ("key") DO UPDATE SET "value" = 'true'::jsonb, "updatedAt" = NOW();
