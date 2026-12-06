-- Owner-reported number of people who joined the giveaway on the owner's social channels (supplied by the owner
-- on 2026-12-06). Shown separately from verified on-site entries; editable in /admin/settings.
INSERT INTO "Setting" ("key", "value", "updatedAt") VALUES ('giveaway.social_joined', '9000'::jsonb, NOW())
ON CONFLICT ("key") DO NOTHING;
