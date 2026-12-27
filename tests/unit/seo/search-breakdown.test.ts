import { expect, it } from "vitest";
import { segments } from "@/lib/admin/search-breakdown";
import { auditHtml } from "@/lib/seo-autopilot";

const row = (key: string, impressions: number, position: number) => ({ keys: [key], impressions, position, clicks: 0, ctr: 0 });
it("groups reported search rows by topic without retaining queries", () => {
  const data = segments("query", [row("reflex 2", 30, 10), row("anti-lag", 10, 2), row("personal name", 3, 6)]);
  expect(data.get("Reflex and Anti-Lag")).toEqual({ impressions: 40, clicks: 0, position: 8 });
  expect([...data.keys()]).toEqual(["Reflex and Anti-Lag", "Other disclosed terms"]);
});
it("only returns explicitly public paths and preserves absent pages", () => {
  const data = segments("page", [row("https://cs2police.com/report-now?id=example", 1, 1), row("https://cs2police.com/", 5, 3)]);
  expect([...data.keys()]).toEqual(["/"]);
  expect(data.has("/report-now")).toBe(false);
});
it("detects a Google-specific block even with a permissive default", () => {
  expect(auditHtml('<meta name="robots" content="index"><meta name="googlebot" content="none">').noindex).toBe(true);
});
