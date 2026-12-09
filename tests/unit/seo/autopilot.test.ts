import { describe, expect, it } from "vitest";
import type { SeoUrlStatus } from "@prisma/client";
import { auditHtml, buildActions, pickForInspection, vetProposal } from "@/lib/seo-autopilot";
import { parseInspection } from "@/lib/admin/gsc";

const O = "https://cs2police.com";
const NOW = Date.parse("2026-12-09T12:00:00Z");
const row = (p: Partial<SeoUrlStatus> & { path: string }): SeoUrlStatus => ({
  url: `${O}${p.path}`, inSitemap: true, important: false, verdict: null, coverageState: null, indexingState: null, robotsTxtState: null, pageFetchState: null,
  googleCanonical: null, userCanonical: null, lastCrawlAt: null, inspectedAt: null, inspectError: null, httpStatus: 200, title: `A perfectly normal page title for ${p.path}`,
  description: `A description for ${p.path} that is long enough to pass the length checks without trouble, about one hundred and twenty chars.`, h1Count: 1, noindex: false,
  canonical: `${O}${p.path}`, auditedAt: new Date(NOW), indexNowAt: null, links: [], createdAt: new Date(NOW), updatedAt: new Date(NOW), ...p,
});

describe("pickForInspection", () => {
  it("puts stale key pages first, then never-checked, then not-indexed, then old indexed; skips fresh and non-sitemap", () => {
    const d = (h: number) => new Date(NOW - h * 3600_000);
    const rows = [
      { url: "fresh", important: false, verdict: "PASS", inspectedAt: d(1), inSitemap: true },
      { url: "old-indexed", important: false, verdict: "PASS", inspectedAt: d(24 * 20), inSitemap: true },
      { url: "not-indexed", important: false, verdict: "NEUTRAL", inspectedAt: d(72), inSitemap: true },
      { url: "never", important: false, verdict: null, inspectedAt: null, inSitemap: true },
      { url: "key", important: true, verdict: "PASS", inspectedAt: d(30), inSitemap: true },
      { url: "gone", important: false, verdict: null, inspectedAt: null, inSitemap: false },
    ];
    expect(pickForInspection(rows, NOW, 10)).toEqual(["key", "never", "not-indexed", "old-indexed"]);
    expect(pickForInspection(rows, NOW, 2)).toEqual(["key", "never"]);
  });
});

describe("auditHtml", () => {
  it("reads title, description, canonical, robots and H1 count", () => {
    const a = auditHtml(`<html><head><title>Report &amp; check</title><meta name="description" content="Hello &quot;world&quot;"/><meta name="robots" content="noindex, follow"/><link rel="canonical" href="https://cs2police.com/x"/></head><body><h1 class="a">One</h1><h1>Two</h1></body></html>`);
    expect(a).toEqual({ title: "Report & check", description: 'Hello "world"', noindex: true, canonical: "https://cs2police.com/x", h1Count: 2, links: [] });
  });
  it("handles a page with nothing", () => {
    expect(auditHtml("<html></html>")).toEqual({ title: null, description: null, noindex: false, canonical: null, h1Count: 0, links: [] });
  });
});

describe("buildActions", () => {
  const kinds = (rs: SeoUrlStatus[], ...rest: Parameters<typeof buildActions> extends [unknown, ...infer R] ? R : never) => buildActions(rs, ...rest).map((a) => `${a.kind}:${a.path}`);
  it("a clean, indexed page produces no action", () => {
    expect(buildActions([row({ path: "/ok", verdict: "PASS", coverageState: "Submitted and indexed" })], [], [], O)).toEqual([]);
  });
  it("flags broken URLs and skips their other checks", () => {
    expect(kinds([row({ path: "/gone", httpStatus: 404, title: null })], [], [], O)).toEqual(["broken_url:/gone"]);
  });
  it("flags noindex, canonical, Google canonical, robots and fetch problems", () => {
    const k = kinds([row({ path: "/a", noindex: true, canonical: `${O}/b`, googleCanonical: `${O}/c`, userCanonical: `${O}/a`, robotsTxtState: "DISALLOWED", pageFetchState: "SOFT_404" })], [], [], O);
    expect(k).toEqual(expect.arrayContaining(["noindex_in_sitemap:/a", "canonical_mismatch:/a", "google_canonical:/a", "robots_blocked:/a", "google_fetch_error:/a"]));
  });
  it("key pages unknown to Google are high priority; ordinary ones low", () => {
    const a = buildActions([row({ path: "/report-now", important: true, verdict: "NEUTRAL", coverageState: "URL is unknown to Google" }), row({ path: "/x", verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed" })], [], [], O);
    expect(a.map((x) => [x.kind, x.path, x.severity])).toEqual([["not_discovered", "/report-now", "high"], ["not_discovered", "/x", "low"]]);
  });
  it("crawled-not-indexed asks for content work", () => {
    expect(kinds([row({ path: "/thin", verdict: "NEUTRAL", coverageState: "Crawled - currently not indexed" })], [], [], O)).toEqual(["crawled_not_indexed:/thin"]);
  });
  it("checks title, description and H1, and finds duplicates", () => {
    const k = kinds([row({ path: "/a", title: "Short", description: "Tiny", h1Count: 0 }), row({ path: "/b", title: "Same title used twice on this site" }), row({ path: "/c", title: "Same title used twice on this site" })], [], [], O);
    expect(k).toEqual(expect.arrayContaining(["title_length:/a", "description_length:/a", "h1_count:/a", "duplicate_title:/b", "duplicate_title:/c"]));
  });
  it("needs real impressions before calling CTR low, and finds striking-distance and title gaps", () => {
    const pages = [{ path: "/p", clicks: 0, impressions: 300, ctr: 0, position: 4 }, { path: "/q", clicks: 0, impressions: 50, ctr: 0, position: 4 }];
    const queries = [{ query: "vac ban checker free", path: "/p", clicks: 0, impressions: 40, ctr: 0, position: 12 }];
    const a = buildActions([row({ path: "/p", verdict: "PASS", title: "Steam profile lookup tool page" }), row({ path: "/q", verdict: "PASS" })], pages, queries, O);
    expect(a.map((x) => `${x.kind}:${x.path}`).sort()).toEqual(["low_ctr:/p", "query_not_in_title:/p", "striking_distance:/p"]);
    expect(a.find((x) => x.kind === "low_ctr")!.data).toMatchObject({ queries: ["vac ban checker free"] });
  });
  it("keys are stable across runs", () => {
    const r = [row({ path: "/a", title: "x" })];
    expect(buildActions(r, [], [], O).map((a) => a.key)).toEqual(buildActions(r, [], [], O).map((a) => a.key));
  });
});

describe("vetProposal", () => {
  it("accepts a well-sized, honest proposal", () => {
    expect(vetProposal({ title: "Free CS2 VAC Ban Checker: Look Up Any Steam Profile", description: "Paste a Steam profile link or SteamID to see VAC, game and community bans from the official Steam Web API, with the time each was fetched." })).not.toBeNull();
  });
  it("rejects wrong lengths and forbidden promises", () => {
    expect(vetProposal({ title: "Too short", description: "x".repeat(120) })).toBeNull();
    expect(vetProposal({ title: "Get cheaters banned guaranteed with our free tool", description: "x".repeat(120) })).toBeNull();
    expect(vetProposal({ title: "A fine CS2 report preparation tool title", description: "Instant ban for every cheater you report with our tool, we promise you will see results quickly and simply." })).toBeNull();
  });
});

describe("parseInspection", () => {
  it("maps the URL Inspection answer and rejects junk", () => {
    expect(parseInspection({ inspectionResult: { indexStatusResult: { verdict: "PASS", coverageState: "Submitted and indexed", lastCrawlTime: "2026-12-09T04:33:41Z", googleCanonical: `${O}/` } } })).toMatchObject({ verdict: "PASS", coverageState: "Submitted and indexed", googleCanonical: `${O}/`, robotsTxtState: null });
    expect(parseInspection({})).toBeNull();
    expect(parseInspection(null)).toBeNull();
  });
});
