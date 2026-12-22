import { expect, it } from "vitest";
import { visibilityChange } from "@/lib/admin/daily-search";
import { submissionPaths } from "@/lib/admin/gsc";
import { fieldNotes } from "@/content/field-notes";
import { revise } from "@/lib/page-revisions";

const days = [11,12,13,18,19,20].map(day => ({
  keys: ["2026-12-" + day], clicks: day < 18 ? 12 : 2, impressions: day < 18 ? 1000 : 10,
  ctr: .01, position: day < 18 ? 9 : 19,
}));
it("checks matched final days and avoids ranking alerts from a tiny sample", () => {
  const change = visibilityChange([...days].reverse());
  expect(change?.previous.impressions).toBe(3000);
  expect(change?.current.impressions).toBe(30);
  expect(change?.alerts).toHaveLength(2);
  expect(visibilityChange(days.slice(1))).toBeNull();
  expect(visibilityChange(days.map(d => ({ ...d, impressions: 120, clicks: 10 })))?.alerts).toEqual(["Average position worsened by at least five places"]);
});
it("only submits the index on a refresh and respects a partial Google receipt", () => {
  const o = "https://cs2police.com";
  expect(submissionPaths([],[],o)).toEqual([o+"/sitemap.xml"]);
  expect(submissionPaths(["news","tools","tools"],["/sitemap.xml","/sitemaps/news.xml"],o)).toEqual([o+"/sitemaps/tools.xml"]);
});
it("keeps English worked examples distinct and preserves unrelated modification dates", () => {
  expect(new Set(Object.values(fieldNotes).map(n=>n.text)).size).toBe(Object.keys(fieldNotes).length);
  const origin = "https://cs2police.com";
  const urls = [{loc:origin+"/guides/vac-ban-vs-game-ban"}, {loc:origin+"/guides/unrelated"}];
  const initial = revise("guides",urls,origin,null,"2026-12-20");
  const after = revise("guides",[{...urls[0],revision:"corrected"},urls[1]],origin,initial.state,"2026-12-22");
  expect(after.changed).toEqual(["/guides/vac-ban-vs-game-ban"]);
  expect(after.urls[1].lastmod).toBeUndefined();
});
