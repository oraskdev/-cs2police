ALTER TABLE "Giveaway" ADD COLUMN "milestoneStartEntries" INTEGER;

-- Anchor the launch giveaway at rollout so the first increase requires 100 new net entries.
UPDATE "Giveaway" g SET "milestoneStartEntries" = (
  SELECT COUNT(*)::integer FROM "GiveawayEntry" e
  WHERE e."giveawayId" = g.id AND e."disqualifiedAt" IS NULL
) WHERE g.slug = 'christmas-gloves';
