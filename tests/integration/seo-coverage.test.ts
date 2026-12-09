import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Every Google and network call is mocked: no request leaves the test.
const gsc = vi.hoisted(() => ({
  client: null as null | { sa: unknown; siteUrl: string },
  inspect: vi.fn(),
  submit: vi.fn(async () => ({ at: new Date().toISOString(), trigger: "auto" as const, submitted: ["http://localhost:3000/sitemap.xml"], failed: [] })),
}));
const net = vi.hoisted(() => ({ providerFetch: vi.fn(async () => new Response("", { status: 202 })) }));

vi.mock("@/lib/admin/gsc", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin/gsc")>()),
  gscClient: async () => gsc.client,
  inspectUrl: (_c: unknown, url: string) => gsc.inspect(url),
  submitSitemaps: gsc.submit,
}));
vi.mock("@/lib/usage", async (orig) => ({ ...(await orig<typeof import("@/lib/usage")>()), providerFetch: net.providerFetch }));
// The live sitemap is not served in tests: force the in-process fallback.
vi.mock("@/lib/seo-sitemap-live", async (orig) => ({ ...(await orig<typeof import("@/lib/seo-sitemap-live")>()), readLiveSitemap: async () => { throw new Error("offline"); } }));

import { db } from "@/lib/db";
import { COVERAGE_DAY_KEY, coverageOverview, runCoverage } from "@/lib/seo-coverage";
import { INDEXNOW_ENDPOINT, resubmitNotIndexed } from "@/lib/seo-indexnow";

const wipe = async () => {
  await db.seoCoverageLog.deleteMany({});
  await db.seoCoverageSnapshot.deleteMany({});
  await db.seoUrlStatus.deleteMany({});
  await db.setting.deleteMany({ where: { key: COVERAGE_DAY_KEY } });
};
const ENV = { RENDER: process.env.RENDER, RENDER_GIT_COMMIT: process.env.RENDER_GIT_COMMIT, INDEXNOW_KEY: process.env.INDEXNOW_KEY };
const restoreEnv = () => { for (const [k, v] of Object.entries(ENV)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };

beforeAll(wipe);
afterAll(async () => { await wipe(); restoreEnv(); });
afterEach(() => { restoreEnv(); vi.clearAllMocks(); });

const notIndexed = { verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed", indexingState: "INDEXING_ALLOWED", robotsTxtState: "ALLOWED", pageFetchState: "PAGE_FETCH_STATE_UNSPECIFIED", googleCanonical: null, userCanonical: null, lastCrawlTime: null };
const indexed = (url: string) => ({ verdict: "PASS", coverageState: "Submitted and indexed", indexingState: "INDEXING_ALLOWED", robotsTxtState: "ALLOWED", pageFetchState: "SUCCESSFUL", googleCanonical: url, userCanonical: url, lastCrawlTime: "2026-12-01T10:00:00Z" });

describe("index coverage: empty state", () => {
  it("shows a calm empty state and does nothing when Search Console is not configured", async () => {
    gsc.client = null;
    const run = await runCoverage({ delayMs: 0 });
    expect(run.skipped).toBe("Search Console is not configured");
    expect(gsc.inspect).not.toHaveBeenCalled();
    const o = await coverageOverview();
    expect(o).toMatchObject({ configured: false, snapshots: [], log: [], problems: [] });
    expect(o.current).toMatchObject({ inspected: 0, indexed: 0, pctIndexed: null });
    expect(o.today).toMatchObject({ used: 0, cap: 300 });
  });
});

describe("index coverage: run", () => {
  it("inspects never-inspected URLs first under the per-run limit, writes a snapshot and logs the run", async () => {
    gsc.client = { sa: {}, siteUrl: "sc-domain:localhost" };
    let i = 0;
    gsc.inspect.mockImplementation(async (url: string) => (i++ % 2 === 0 ? indexed(url) : notIndexed));
    const run = await runCoverage({ delayMs: 0, perRunMax: 40 });
    expect(run).toMatchObject({ source: "generated", attempted: 40, inspected: 40, indexed: 20, notIndexed: 20, cap: 300, usedToday: 40 });
    expect(run.sitemapUrls).toBeGreaterThan(50);
    expect(run.newUrls).toBe(run.sitemapUrls);
    // New sitemap URLs → sitemap resubmission (b).
    expect(gsc.submit).toHaveBeenCalledWith("auto");
    // Not production → no IndexNow request at all (a).
    expect(run.indexNow?.skipped).toMatch(/not production/);
    expect(net.providerFetch).not.toHaveBeenCalled();

    const snap = await db.seoCoverageSnapshot.findUnique({ where: { day: new Date().toISOString().slice(0, 10) } });
    expect(snap).toMatchObject({ inspected: 40, indexed: 20 });
    expect((snap!.counts as Record<string, number>)["Not inspected yet"]).toBe(snap!.total - 40);
    // No problems were detected, so no "problems" entry: only the run and the sitemap resubmission are logged.
    expect((await db.seoCoverageLog.findMany()).map((l) => l.kind).sort()).toEqual(["run", "sitemap"]);

    // The second run continues with URLs never inspected before.
    const before = new Set((await db.seoUrlStatus.findMany({ where: { inspectedAt: { not: null } }, select: { url: true } })).map((r) => r.url));
    gsc.inspect.mockClear();
    await runCoverage({ delayMs: 0, perRunMax: 10 });
    const second = gsc.inspect.mock.calls.map((c) => c[0] as string);
    expect(second).toHaveLength(10);
    for (const u of second) expect(before.has(u)).toBe(false);
  });

  it("stops cleanly on a quota error, logs it and does not inspect again the same day", async () => {
    gsc.client = { sa: {}, siteUrl: "sc-domain:localhost" };
    let n = 0;
    gsc.inspect.mockImplementation(async () => { if (++n === 3) throw new Error("Google API HTTP 429: Quota exceeded"); return notIndexed; });
    const run = await runCoverage({ delayMs: 0, perRunMax: 50 });
    expect(run.stopped).toMatch(/^quota/);
    expect(run.attempted).toBeLessThanOrEqual(4); // two workers: at most one more request was already in flight
    const stop = await db.seoCoverageLog.findFirst({ where: { kind: "quota_stop" } });
    expect(stop?.ok).toBe(false);
    gsc.inspect.mockClear();
    const again = await runCoverage({ delayMs: 0, trigger: "manual" });
    expect(gsc.inspect).not.toHaveBeenCalled();
    expect(again.attempted).toBeUndefined();
    expect(await db.seoCoverageLog.findFirst({ where: { kind: "run", detail: { contains: "quota was reached" } } })).not.toBeNull();
  });

  it("enforces the daily cap", async () => {
    gsc.client = { sa: {}, siteUrl: "sc-domain:localhost" };
    const day = new Date().toISOString().slice(0, 10);
    await db.setting.upsert({ where: { key: COVERAGE_DAY_KEY }, create: { key: COVERAGE_DAY_KEY, value: { day, used: 295, cap: 300 } }, update: { value: { day, used: 295, cap: 300 } } });
    gsc.inspect.mockImplementation(async () => notIndexed);
    const run = await runCoverage({ delayMs: 0, perRunMax: 100 });
    expect(run.attempted).toBe(5);
    expect(run.usedToday).toBe(300);
    gsc.inspect.mockClear();
    await runCoverage({ delayMs: 0 });
    expect(gsc.inspect).not.toHaveBeenCalled();
  });
});

describe("index coverage: IndexNow", () => {
  it("submits only in production, in batches of at most 100, and at most once per URL per 7 days", async () => {
    process.env.INDEXNOW_KEY = "0123456789abcdef0123456789abcdef";
    delete process.env.RENDER; delete process.env.RENDER_GIT_COMMIT;
    expect((await resubmitNotIndexed()).skipped).toMatch(/not production/);
    expect(net.providerFetch).not.toHaveBeenCalled();

    process.env.RENDER = "true";
    const due = await db.seoUrlStatus.count({ where: { inSitemap: true, verdict: { not: "PASS" }, NOT: { verdict: null } } });
    expect(due).toBeGreaterThan(0);
    const first = await resubmitNotIndexed();
    expect(first.submitted).toBe(due);
    expect(first.batches).toBe(Math.ceil(due / 100));
    expect(net.providerFetch).toHaveBeenCalledTimes(first.batches);
    const calls = net.providerFetch.mock.calls as unknown as [string, string, RequestInit][];
    for (const [provider, url, init] of calls) {
      expect(provider).toBe("indexnow");
      expect(url).toBe(INDEXNOW_ENDPOINT);
      const b = JSON.parse(String(init.body)) as { host: string; key: string; keyLocation: string; urlList: string[] };
      expect(b).toMatchObject({ host: "localhost:3000", keyLocation: "http://localhost:3000/indexnow-key.txt" });
      expect(b.urlList.length).toBeLessThanOrEqual(100);
    }
    expect(await db.seoCoverageLog.count({ where: { kind: "indexnow", ok: true } })).toBe(1);

    net.providerFetch.mockClear();
    const second = await resubmitNotIndexed();
    expect(second.submitted).toBe(0);
    expect(net.providerFetch).not.toHaveBeenCalled();

    // Eight days later the same URLs are due again.
    const later = await resubmitNotIndexed({ now: new Date(Date.now() + 8 * 86_400_000) });
    expect(later.submitted).toBe(due);
  });

  it("skips without a key and logs a failed submission", async () => {
    process.env.RENDER = "true";
    delete process.env.INDEXNOW_KEY;
    expect((await resubmitNotIndexed()).skipped).toMatch(/INDEXNOW_KEY/);
    process.env.INDEXNOW_KEY = "0123456789abcdef0123456789abcdef";
    net.providerFetch.mockResolvedValueOnce(new Response("", { status: 403 }));
    const r = await resubmitNotIndexed({ now: new Date(Date.now() + 30 * 86_400_000) });
    expect(r.error).toBe("IndexNow HTTP 403");
    expect(r.submitted).toBe(0);
    expect(await db.seoCoverageLog.findFirst({ where: { kind: "indexnow", ok: false } })).not.toBeNull();
  });
});

describe("index coverage: overview", () => {
  it("reports counts, snapshots and the last actions", async () => {
    gsc.client = { sa: {}, siteUrl: "sc-domain:localhost" };
    const o = await coverageOverview();
    expect(o.configured).toBe(true);
    expect(o.current.inspected).toBeGreaterThan(0);
    expect(o.snapshots.length).toBe(1);
    expect(o.log.length).toBeGreaterThan(0);
    expect(o.log.length).toBeLessThanOrEqual(50);
  });
});
