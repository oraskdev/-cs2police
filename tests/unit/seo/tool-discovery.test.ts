import { expect, it } from "vitest";
import { LIVE_TOOLS } from "@/tools/registry";
import { toolPath } from "@/tools/path";
import { toolSnapshot } from "@/lib/tool-discovery";
import robots from "@/app/robots";

const day = "2026-12-12";
const next = "2026-12-13";
const initial = toolSnapshot(LIVE_TOOLS, {}, {}, day);

it("lists each canonical tool once and keeps review dates across unchanged deployments", () => {
  const paths = LIVE_TOOLS.map((t) => toolPath(t.slug));
  expect(new Set(paths).size).toBe(paths.length);
  for (const path of paths) expect(initial.snapshot[path].lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(paths).toContain("/report-now");
  expect(paths).not.toContain("/report-cs2-player");
  expect(initial.snapshot["/cs2-inventory-value"].lastmod >= "2026-12-11").toBe(true);
  expect(toolSnapshot(LIVE_TOOLS, initial.snapshot, {}, next)).toEqual({ snapshot: initial.snapshot, changed: [] });
});

it("detects additions, same-day metadata edits, and maintenance notices without pinging other tools", () => {
  const added = { ...LIVE_TOOLS[0], slug: "new-tool" };
  const result = toolSnapshot([...LIVE_TOOLS, added], initial.snapshot, {}, next);
  expect(result.changed.sort()).toEqual(["/", "/new-tool", "/tools", "/tools/" + added.department]);
  expect(result.snapshot["/new-tool"].lastmod).toBe(next);
  const revised = { ...added, description: "Corrected content" };
  const edit = toolSnapshot([...LIVE_TOOLS, revised], result.snapshot, {}, next);
  expect(edit.changed).toEqual(["/new-tool"]);
  expect(toolSnapshot(LIVE_TOOLS, initial.snapshot, { "cs2-inventory-value": { notice: "Prices delayed" } }, next).changed).toEqual(["/cs2-inventory-value"]);
  const removed = toolSnapshot(LIVE_TOOLS, result.snapshot, {}, next);
  expect(removed.snapshot["/new-tool"]).toBeUndefined();
  expect(removed.changed).toContain("/tools");
});

it("allows OAI-SearchBot on public pages and excludes private sections", () => {
  const rules = robots().rules;
  const rule = Array.isArray(rules) && rules.find((r) => r.userAgent?.includes("OAI-SearchBot"));
  expect(rule).toMatchObject({ allow: "/", disallow: expect.arrayContaining(["/admin", "/dashboard", "/api/"]) });
});
