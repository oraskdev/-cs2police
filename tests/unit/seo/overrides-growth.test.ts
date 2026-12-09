import { describe, expect, it } from "vitest";
import { evaluateChange, pendingPublish, qualityGate } from "@/lib/seo-overrides";
import { exportMap } from "@/lib/seo-overrides-core";
import { mainLinks } from "@/lib/seo-autopilot";
import { contentGaps, decliningPages, deviceSplit, emergingQueries, linkOpportunities, positionBand, siteSearchSummary } from "@/lib/seo-growth";

const T = "VAC ban checker for any Steam profile, free";
const D = "Check whether a Steam account has VAC, game or community bans on record, using Steam's public data. Free, no sign-in needed.";
const ctx = { otherTitles: ["Steam profile checker | CS2Police"], otherDescriptions: ["Something else entirely, long enough to be a real description of another page on the site."] };
const m = (impressions: number, ctr: number, position = 9) => ({ clicks: Math.round(impressions * ctr), impressions, ctr, position, from: "2026-11-01", to: "2026-11-28" });

describe("quality gate", () => {
  it("accepts a well-formed, unique change", () => expect(qualityGate({ title: T, description: D }, ctx)).toMatchObject({ ok: true, title: T }));
  it("rejects bad lengths and forbidden claims", () => {
    expect(qualityGate({ title: "Too short", description: D }, ctx).ok).toBe(false);
    expect(qualityGate({ title: "Get cheaters banned instantly — guaranteed!", description: D }, ctx).ok).toBe(false);
  });
  it("rejects duplicates of other pages (ignoring the brand suffix) and no-op changes", () => {
    expect(qualityGate({ title: "Steam profile checker", description: D }, { ...ctx, otherTitles: ["Steam profile checker | CS2Police"] })).toMatchObject({ ok: false });
    expect(qualityGate({ title: "Steam profile checker for CS2 players", description: D }, { ...ctx, otherDescriptions: [D] })).toMatchObject({ ok: false });
    expect(qualityGate({ title: T, description: D }, { ...ctx, current: { title: `${T} | CS2Police`, description: D } })).toMatchObject({ ok: false });
  });
  it("rejects shouting and stacked punctuation", () => expect(qualityGate({ title: "FREE VAC CHECKER for every Steam account!!", description: D }, ctx).ok).toBe(false));
});

describe("evaluation", () => {
  it("is inconclusive without enough impressions", () => expect(evaluateChange(m(50, 0.05), m(500, 0.01)).verdict).toBe("inconclusive"));
  it("rolls back when CTR falls by more than 20%", () => expect(evaluateChange(m(400, 0.05), m(400, 0.035)).verdict).toBe("rollback"));
  it("keeps a neutral or better change", () => expect(evaluateChange(m(400, 0.05), m(420, 0.045)).verdict).toBe("keep"));
  it("is inconclusive with missing data", () => expect(evaluateChange(null, m(400, 0.05)).verdict).toBe("inconclusive"));
});

describe("export", () => {
  const rows = [
    { path: "/a", title: "old", description: "d1", status: "LIVE", appliedAt: new Date("2026-11-01") },
    { path: "/a", title: "new", description: "d2", status: "APPLIED", appliedAt: new Date("2026-12-01") },
    { path: "/b", title: "gone", description: "d", status: "ROLLED_BACK", appliedAt: new Date("2026-12-01") },
    { path: "/c", title: "p", description: "d", status: "PROPOSED", appliedAt: null },
  ];
  it("keeps only the newest applied/live change per path", () => expect(exportMap(rows)).toEqual({ "/a": { title: "new", description: "d2" } }));
  it("counts pages whose build differs from the database", () => {
    expect(pendingPublish(rows, { "/a": { title: "new", description: "d2" } })).toBe(0);
    expect(pendingPublish(rows, { "/a": { title: "old", description: "d1" }, "/b": { title: "gone", description: "d" } })).toBe(2);
  });
});

describe("main-content links", () => {
  it("collects internal links inside <main> only", () => {
    const html = `<header><a href="/tools">Tools</a></header><main><a href="/vac-ban-checker?x=1">a</a><a href="https://cs2police.com/guides/x/">b</a><a href="https://other.com/">c</a><a href="/api/x">d</a><a href="#top">e</a></main><footer><a href="/privacy">p</a></footer>`;
    expect(mainLinks(html, "https://cs2police.com").sort()).toEqual(["/guides/x", "/vac-ban-checker"]);
  });
  it("returns nothing without a main element", () => expect(mainLinks("<a href='/x'>x</a>")).toEqual([]));
});

describe("growth intelligence", () => {
  const q = (query: string, impressions: number, position = 15) => ({ query, clicks: 0, impressions, ctr: 0, position });
  it("finds new and fast-growing queries", () => {
    const out = emergingQueries([q("cs2 launch options", 30), q("vac checker", 30), q("old", 6)], [q("vac checker", 90), q("old", 60)], 7, 21);
    expect(out.map((x) => x.query)).toEqual(["cs2 launch options"]); // vac checker: 30/7 vs 90/21 is 1x; old: below 3x
    const g = emergingQueries([q("x", 21)], [q("x", 9)], 7, 21);
    expect(g[0].growth).toBeCloseTo(7);
  });
  it("filters positions 11–30", () => expect(positionBand([{ ...q("a", 10, 12), path: "/a" }, { ...q("b", 10, 5), path: "/b" }, { ...q("c", 10, 31), path: "/c" }]).map((r) => r.query)).toEqual(["a"]));
  it("flags declining pages", () => {
    const d = decliningPages([{ path: "/a", clicks: 2, impressions: 300, ctr: 0, position: 9 }], [{ path: "/a", clicks: 10, impressions: 320, ctr: 0, position: 8 }, { path: "/b", clicks: 1, impressions: 50, ctr: 0, position: 8 }]);
    expect(d.map((x) => [x.path, x.reason])).toEqual([["/a", "clicks"]]);
  });
  it("finds content gaps only where no title covers the query", () => {
    const rows = [{ ...q("cs2 sticker capsule prices", 40, 35), path: "/x" }, { ...q("vac ban checker", 40, 25), path: "/vac-ban-checker" }];
    const gaps = contentGaps(rows, [{ path: "/vac-ban-checker", title: "VAC ban checker | CS2Police" }]);
    expect(gaps.map((g) => g.query)).toEqual(["cs2 sticker capsule prices"]);
  });
  it("suggests link sources for under-linked ranking pages", () => {
    const pages = [{ path: "/vac-ban-checker", clicks: 1, impressions: 200, ctr: 0, position: 12 }];
    const audited = [{ path: "/vac-ban-checker", title: "VAC ban checker", links: [] }, { path: "/guides/vac", title: "How VAC bans work", links: [] }, { path: "/x", title: "Unrelated", links: [] }];
    const out = linkOpportunities(pages, audited, new Map([["/vac-ban-checker", "vac ban check"]]));
    expect(out[0]).toMatchObject({ path: "/vac-ban-checker", inlinks: 0, sources: ["/guides/vac"] });
  });
  it("flags weak mobile results", () => {
    const r = deviceSplit([{ keys: ["MOBILE"], clicks: 1, impressions: 100, ctr: 0.01, position: 20 }, { keys: ["DESKTOP"], clicks: 5, impressions: 100, ctr: 0.05, position: 12 }]);
    expect(r.issues).toHaveLength(2);
  });
  it("summarises on-site searches", () => {
    const s = siteSearchSummary([{ props: { q: "Crosshair", results: 3 } }, { props: { q: "crosshair", results: 2 } }, { props: { q: "xyz", noResults: true } }, { props: null }]);
    expect(s.top[0]).toEqual({ q: "crosshair", n: 2, empty: 0 });
    expect(s.noResults).toEqual([{ q: "xyz", n: 1, empty: 1 }]);
  });
});
