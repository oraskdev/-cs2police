import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  FEEDBACK_STATUSES, PUBLIC_STATUSES, RATING_MIN_COUNT, VOTABLE_STATUSES, cleanText, isPublicStatus, isVotableStatus, summarizeRatings,
} from "@/lib/feedback-shared";

describe("cleanText", () => {
  it("strips tags, stray angle brackets and control characters", () => {
    expect(cleanText("<b>Hi</b> <script>alert(1)</script>there", false)).toBe("Hi alert(1) there");
    expect(cleanText("a < b > c", false)).toBe("a b c");
    expect(cleanText("zero​width‮rtl\u0007bell", false)).toBe("zerowidthrtlbell");
  });
  it("collapses whitespace; keeps paragraph breaks in multiline mode", () => {
    expect(cleanText("  one\r\n\r\n\r\n\r\ntwo   three  ")).toBe("one\n\ntwo three");
    expect(cleanText("one\n\ntwo", false)).toBe("one two");
  });
});

describe("status sets", () => {
  it("never makes pending, declined or spam public", () => {
    for (const s of ["pending", "declined", "spam"]) expect(isPublicStatus(s)).toBe(false);
    for (const s of PUBLIC_STATUSES) expect(isPublicStatus(s)).toBe(true);
  });
  it("only allows votes on approved and planned items", () => {
    expect([...VOTABLE_STATUSES].sort()).toEqual(["approved", "planned"]);
    for (const s of FEEDBACK_STATUSES) expect(isVotableStatus(s)).toBe(s === "approved" || s === "planned");
  });
  it("matches the database CHECK constraint", () => {
    const sql = readFileSync(path.resolve(__dirname, "../../../prisma/migrations/20261209160000_feedback/migration.sql"), "utf8");
    for (const s of FEEDBACK_STATUSES) expect(sql).toContain(`'${s}'`);
  });
});

describe("summarizeRatings", () => {
  it("hides average and count below the threshold", () => {
    expect(summarizeRatings({ count: RATING_MIN_COUNT - 1, sum: 20 }, 5)).toEqual({ enough: false, average: null, count: null, mine: 5 });
    expect(summarizeRatings({ count: 0, sum: 0 }, null)).toEqual({ enough: false, average: null, count: null, mine: null });
  });
  it("rounds the average to one decimal at or above the threshold", () => {
    expect(summarizeRatings({ count: 6, sum: 25 }, null)).toEqual({ enough: true, average: 4.2, count: 6, mine: null });
  });
});

describe("no fake engagement", () => {
  it("emits no AggregateRating structured data anywhere in the app", () => {
    const files = ["src/components/ToolPage.tsx", "src/lib/seo.ts", "src/components/feedback/ToolRating.tsx", "src/app/(site)/roadmap/page.tsx"];
    for (const f of files) expect(readFileSync(path.resolve(__dirname, "../../..", f), "utf8")).not.toMatch(/"AggregateRating"|aggregateRating/);
  });
  it("the feedback migration seeds no rows", () => {
    const sql = readFileSync(path.resolve(__dirname, "../../../prisma/migrations/20261209160000_feedback/migration.sql"), "utf8");
    expect(sql).not.toMatch(/INSERT\s+INTO/i);
  });
});
