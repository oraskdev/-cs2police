-- Keep this explainer inside the editorial description length.
UPDATE "ContentItem"
SET description = 'Valve''s public VAC page says bans come from detection and that the details stay unpublished. It does not list third-party report bots.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE type = 'NEWS' AND slug = 'what-valve-says-about-vac' AND locale = 'en';
