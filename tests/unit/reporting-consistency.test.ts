import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { misleadingReporting } from "@/lib/reporting-copy";
import { HOME_EN, REPORT_EN } from "@/i18n/sources/home";
import { PREFIXED_LOCALES } from "@/i18n/config";
import words from "@/i18n/reporting.json";

it("keeps the 22 reporting paths complete and separates preparation from submission", () => {
  expect(Object.keys(words).sort()).toEqual(["en", ...PREFIXED_LOCALES].sort());
  for (const locale of PREFIXED_LOCALES) {
    const pages = JSON.parse(readFileSync(`src/i18n/content/${locale}.json`, "utf8"));
    const report = pages["/report-now"];
    expect(report.lead).toBe(words[locale].lead);
    expect(report.categories).toHaveLength(5);
    expect(report.massBody).toBe(words[locale].paid);
    expect(pages["/"].faq[2].a).toContain(words[locale].alert);
    expect(pages["/guides/how-to-report-a-cheater-in-cs2"].sections).toHaveLength(6);
    expect(Object.keys(words[locale])).toEqual(Object.keys(words.en));
  }
  for (const text of [JSON.stringify([HOME_EN, REPORT_EN]), ...[
    "app/(site)/page.tsx", "app/(site)/rp/page.tsx", "app/(site)/report-now/page.tsx",
    "app/llms.txt/route.ts", "tools/groups/steam.meta.ts", "components/ReportFlow.tsx",
  ].map(file => readFileSync("src/" + file, "utf8"))]) expect(text).not.toMatch(misleadingReporting);
});
