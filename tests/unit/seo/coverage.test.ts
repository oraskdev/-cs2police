import { describe, expect, it } from "vitest";
import type { SeoUrlStatus } from "@prisma/client";
import { aggregateCoverage, coverageHint, dailyCap, dayState, detectProblems, inspectAll, isQuotaError, pickForInspection, problemSummary, remainingBudget } from "@/lib/seo-coverage";
import { pickIndexNow } from "@/lib/seo-indexnow";
import { parseSitemap, readLiveSitemap } from "@/lib/seo-sitemap-live";
import type { Inspection } from "@/lib/admin/gsc";

const O = "https://cs2police.com";
const NOW = Date.parse("2026-12-09T12:00:00Z");
const h = (hours: number) => new Date(NOW - hours * 3600_000);
const row = (p: Partial<SeoUrlStatus> & { path: string }): SeoUrlStatus => ({
  url: `${O}${p.path}`, inSitemap: true, important: false, verdict: null, coverageState: null, indexingState: null, robotsTxtState: null, pageFetchState: null,
  googleCanonical: null, userCanonical: null, lastCrawlAt: null, inspectedAt: null, inspectError: null, httpStatus: 200, title: null, description: null, h1Count: 1, noindex: false,
  canonical: `${O}${p.path}`, auditedAt: null, indexNowAt: null, links: [], createdAt: new Date(NOW), updatedAt: new Date(NOW), ...p,
});
const insp = (verdict: string, coverageState: string): Inspection => ({ verdict, coverageState, indexingState: null, robotsTxtState: "ALLOWED", pageFetchState: "SUCCESSFUL", googleCanonical: null, userCanonical: null, lastCrawlTime: null });

describe("prioritisation", () => {
  const rows = [
    { url: "indexed-fresh", verdict: "PASS", inspectedAt: h(24 * 3), inSitemap: true },
    { url: "indexed-old", verdict: "PASS", inspectedAt: h(24 * 20), inSitemap: true },
    { url: "indexed-older", verdict: "PASS", inspectedAt: h(24 * 30), inSitemap: true },
    { url: "not-indexed-2d", verdict: "NEUTRAL", inspectedAt: h(48), inSitemap: true },
    { url: "not-indexed-5d", verdict: "NEUTRAL", inspectedAt: h(120), inSitemap: true },
    { url: "not-indexed-today", verdict: "NEUTRAL", inspectedAt: h(2), inSitemap: true },
    { url: "never-b", verdict: null, inspectedAt: null, inSitemap: true },
    { url: "never-a", verdict: null, inspectedAt: null, inSitemap: true },
    { url: "left-sitemap", verdict: null, inspectedAt: null, inSitemap: false },
  ];
  it("never inspected → not indexed (oldest inspection first) → indexed older than 14 days", () => {
    expect(pickForInspection(rows, NOW, 50)).toEqual(["never-a", "never-b", "not-indexed-5d", "not-indexed-2d", "indexed-older", "indexed-old"]);
  });
  it("respects the budget and skips URLs already inspected today, fresh indexed URLs and URLs out of the sitemap", () => {
    expect(pickForInspection(rows, NOW, 3)).toEqual(["never-a", "never-b", "not-indexed-5d"]);
    expect(pickForInspection(rows, NOW, 0)).toEqual([]);
  });
});

describe("daily cap and budget", () => {
  it("300 below 1,500 sitemap URLs, 1,000 otherwise", () => {
    expect(dailyCap(378)).toBe(300);
    expect(dailyCap(1499)).toBe(300);
    expect(dailyCap(1500)).toBe(1000);
  });
  it("resets on a new UTC day and stops for the rest of the day after a quota stop", () => {
    const now = new Date(NOW);
    expect(dayState({ day: "2026-12-08", used: 300, cap: 300, stopped: "quota" }, now, 300)).toEqual({ day: "2026-12-09", used: 0, cap: 300 });
    const today = dayState({ day: "2026-12-09", used: 250, cap: 300 }, now, 300);
    expect(remainingBudget(today, 100)).toBe(50);
    expect(remainingBudget(dayState({ day: "2026-12-09", used: 10, stopped: "quota" }, now, 300), 100)).toBe(0);
    expect(remainingBudget(dayState(null, now, 300), 100)).toBe(100);
  });
});

describe("inspectAll", () => {
  it("stops cleanly on a quota error and never runs more than 2 at once", async () => {
    let inFlight = 0, peak = 0, calls = 0;
    const urls = Array.from({ length: 20 }, (_, i) => `u${i}`);
    const results: string[] = [], errors: string[] = [];
    const out = await inspectAll(urls, async (u) => {
      calls++; inFlight++; peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      if (u === "u4") throw new Error("Google API HTTP 429: Quota exceeded for quota metric 'URL inspection requests per day'");
      return insp(u === "u1" ? "PASS" : "NEUTRAL", u === "u1" ? "Submitted and indexed" : "Discovered - currently not indexed");
    }, { concurrency: 5, delayMs: 1, onResult: async (u) => { results.push(u); }, onError: async (u, m) => { errors.push(`${u}:${m.slice(0, 19)}`); } });
    expect(peak).toBeLessThanOrEqual(2);
    expect(out.stopped?.reason).toBe("quota");
    expect(calls).toBeLessThan(urls.length);
    expect(out.attempted).toBe(calls);
    expect(out.errors).toBe(1);
    expect(errors).toEqual(["u4:Google API HTTP 429"]);
    expect(out.indexed).toBe(1);
    expect(out.inspected).toBe(results.length);
  });
  it("counts other errors and goes on", async () => {
    const out = await inspectAll(["a", "b", "c"], async (u) => { if (u === "b") throw new Error("Google did not answer within 15 seconds."); return insp("PASS", "Submitted and indexed"); }, { delayMs: 0 });
    expect(out).toMatchObject({ attempted: 3, inspected: 2, errors: 1, stopped: null });
  });
  it("recognises quota errors", () => {
    expect(isQuotaError("Google API HTTP 429")).toBe(true);
    expect(isQuotaError("Google API HTTP 403: RESOURCE_EXHAUSTED")).toBe(true);
    expect(isQuotaError("Google API HTTP 500: backend error")).toBe(false);
  });
});

describe("state → hint", () => {
  it.each([
    ["Submitted and indexed", "ok", "Indexed"],
    ["Discovered - currently not indexed", "warn", "Discovered, not crawled"],
    ["Crawled - currently not indexed", "warn", "Crawled, not indexed"],
    ["URL is unknown to Google", "warn", "Unknown to Google"],
    ["Duplicate without user-selected canonical", "danger", "Duplicate, no canonical"],
    ["Duplicate, Google chose different canonical than user", "danger", "Google chose another canonical"],
    ["Page with redirect", "danger", "Redirects"],
    ["Not found (404)", "danger", "Not found (404)"],
    ["Excluded by ‘noindex’ tag", "danger", "Excluded by noindex"],
    ["Blocked by robots.txt", "danger", "Blocked by robots.txt"],
    ["Indexed, though blocked by robots.txt", "warn", "Indexed but blocked"],
  ])("%s", (state, tone, label) => {
    const hint = coverageHint(state);
    expect(hint.tone).toBe(tone);
    expect(hint.label).toBe(label);
    expect(hint.explain.length).toBeGreaterThan(20);
    expect(hint.fix.length).toBeGreaterThan(20);
  });
  it("falls back for an unknown state and for no state", () => {
    expect(coverageHint("Something new from Google")).toMatchObject({ tone: "info", label: "Something new from Google" });
    expect(coverageHint(null).label).toBe("Not inspected yet");
  });
});

describe("IndexNow selection (7-day throttle)", () => {
  it("picks not-indexed sitemap URLs not sent in the last 7 days; never indexed, noindex, broken or robots-blocked ones", () => {
    const rows = [
      row({ path: "/never-sent", verdict: "NEUTRAL" }),
      row({ path: "/sent-8d", verdict: "NEUTRAL", indexNowAt: h(24 * 8) }),
      row({ path: "/sent-6d", verdict: "NEUTRAL", indexNowAt: h(24 * 6) }),
      row({ path: "/indexed", verdict: "PASS" }),
      row({ path: "/noindex", verdict: "NEUTRAL", noindex: true }),
      row({ path: "/redirect", verdict: "NEUTRAL", httpStatus: 301 }),
      row({ path: "/robots", verdict: "NEUTRAL", robotsTxtState: "DISALLOWED" }),
      row({ path: "/gone", verdict: "NEUTRAL", inSitemap: false }),
      row({ path: "/uninspected" }),
    ];
    expect(pickIndexNow(rows, NOW).map((r) => r.path)).toEqual(["/never-sent", "/sent-8d"]);
  });
});

describe("snapshot aggregation", () => {
  it("counts by state over sitemap URLs; % indexed is of inspected URLs", () => {
    const c = aggregateCoverage([
      row({ path: "/", verdict: "PASS", coverageState: "Submitted and indexed" }),
      row({ path: "/a", verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed" }),
      row({ path: "/b", verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed" }),
      row({ path: "/c", verdict: "NEUTRAL", coverageState: "URL is unknown to Google" }),
      row({ path: "/d" }),
      row({ path: "/gone", verdict: "PASS", coverageState: "Submitted and indexed", inSitemap: false }),
    ]);
    expect(c).toEqual({
      total: 5, inspected: 4, indexed: 1, notIndexed: 3, pctIndexed: 25,
      counts: { "Submitted and indexed": 1, "Discovered - currently not indexed": 2, "URL is unknown to Google": 1, "Not inspected yet": 1 },
    });
  });
  it("is empty without rows", () => {
    expect(aggregateCoverage([])).toEqual({ total: 0, inspected: 0, indexed: 0, notIndexed: 0, pctIndexed: null, counts: {} });
  });
});

describe("problem detection (report only)", () => {
  it("finds canonical conflicts, redirects, non-200, robots and noindex", () => {
    const p = detectProblems([
      row({ path: "/dup", userCanonical: `${O}/dup`, googleCanonical: `${O}/other` }),
      row({ path: "/agree", userCanonical: `${O}/agree/`, googleCanonical: `${O}/agree` }),
      row({ path: "/declared-elsewhere", userCanonical: `${O}/x`, googleCanonical: `${O}/y` }),
      row({ path: "/moved", httpStatus: 308 }),
      row({ path: "/google-redirect", coverageState: "Page with redirect" }),
      row({ path: "/missing", httpStatus: 404 }),
      row({ path: "/robots", robotsTxtState: "DISALLOWED" }),
      row({ path: "/noindex", noindex: true }),
      row({ path: "/header", indexingState: "BLOCKED_BY_HTTP_HEADER" }),
      row({ path: "/fine", verdict: "PASS", coverageState: "Submitted and indexed" }),
      row({ path: "/off", httpStatus: 404, inSitemap: false }),
    ]);
    expect(p.map((x) => `${x.kind}:${x.path}`)).toEqual([
      "canonical_conflict:/dup", "redirect:/moved", "redirect:/google-redirect", "non_200:/missing", "robots_blocked:/robots", "noindex:/noindex", "noindex:/header",
    ]);
    expect(problemSummary([])).toBe("No problems detected.");
    expect(problemSummary(p)).toContain("Sitemap URL redirects: 2 (/google-redirect, /moved)");
  });
});

describe("live sitemap reader", () => {
  it("parses indexes and url sets", () => {
    expect(parseSitemap(`<sitemapindex><sitemap><loc>${O}/sitemaps/a.xml</loc></sitemap></sitemapindex>`)).toEqual({ index: true, locs: [`${O}/sitemaps/a.xml`] });
    expect(parseSitemap(`<urlset><url><loc> ${O}/x?a=1&amp;b=2 </loc></url></urlset>`)).toEqual({ index: false, locs: [`${O}/x?a=1&b=2`] });
  });
  it("follows the index, ignores foreign hosts and survives a broken child", async () => {
    const docs: Record<string, string> = {
      [`${O}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${O}/sitemaps/a.xml</loc></sitemap><sitemap><loc>${O}/sitemaps/broken.xml</loc></sitemap><sitemap><loc>https://evil.example/s.xml</loc></sitemap></sitemapindex>`,
      [`${O}/sitemaps/a.xml`]: `<urlset><url><loc>${O}/</loc></url><url><loc>${O}/tools</loc></url><url><loc>https://evil.example/x</loc></url></urlset>`,
    };
    const fetched: string[] = [];
    const fake = async (u: string) => { fetched.push(u); return docs[u] ? new Response(docs[u], { status: 200 }) : new Response("no", { status: 404 }); };
    expect(await readLiveSitemap(O, fake)).toEqual([`${O}/`, `${O}/tools`]);
    expect(fetched).not.toContain("https://evil.example/s.xml");
  });
  it("throws when the root sitemap cannot be read", async () => {
    await expect(readLiveSitemap(O, async () => new Response("", { status: 503 }))).rejects.toThrow(/Live sitemap unavailable/);
  });
});
