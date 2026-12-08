-- Replace the old "simulation only" disclaimer if it is still the stored copy.
UPDATE "Setting"
SET value = to_jsonb('Before you report'::text), "updatedAt" = NOW()
WHERE key = 'copy.report_disclaimer_title'
  AND value::text ILIKE '%simulation%';

UPDATE "Setting"
SET value = to_jsonb('This tool is intended for reporting genuine rule violations only. Do not submit a report unless you believe the player broke the rules. Do not use it as a joke, and do not mass-report friends. False or abusive reports can result in bans.

A paid mass report saves the case and watches the public Steam ban record for 90 days. We notify you if a ban appears. Only Valve issues the ban.'::text),
    "updatedAt" = NOW()
WHERE key = 'copy.report_disclaimer_body'
  AND value::text ILIKE '%simulation%';
