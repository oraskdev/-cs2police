-- Existing members and enrollments from an older instance keep the terms they accepted.
-- The current enrollment handler explicitly records the full domain for new members.
ALTER TABLE "NameRewardMember" ADD COLUMN "requiredTag" TEXT NOT NULL DEFAULT 'CS2Police';
