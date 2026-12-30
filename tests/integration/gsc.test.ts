import { generateKeyPairSync } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

// Throwaway key generated at test time; Google is fully mocked.
const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const calls: { method: string; url: string; body: unknown; auth: string | null }[] = [];
const rows = (dims: string[]) => dims.length === 0 ? [{ clicks: 100, impressions: 5000, ctr: 0.02, position: 9 }]
  : dims[0] === "date" ? [{ keys: ["2026-11-10"], clicks: 3, impressions: 150, ctr: 0.02, position: 9 }]
  : dims.length === 2 ? [{ keys: ["vac check", "http://localhost:3000/vac"], clicks: 1, impressions: 400, ctr: 0.0025, position: 7 }]
  : [{ keys: [dims[0] === "page" ? "http://localhost:3000/vac" : "vac check"], clicks: 10, impressions: 400, ctr: 0.025, position: 7 }];

beforeAll(async () => {
  process.env.GSC_SERVICE_ACCOUNT_JSON = Buffer.from(JSON.stringify({ client_email: "bot@p.iam.gserviceaccount.com", private_key: pem })).toString("base64");
  process.env.GSC_SITE_URL = "https://cs2police.test/";
  await db.setting.deleteMany({ where: { key: "seo.gsc.sitemaps.last" } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body ? String(init.body) : null;
    calls.push({ method: init.method ?? "GET", url, body, auth: (init.headers as Record<string, string>)?.Authorization ?? null });
    if (url.startsWith("https://oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "ya29.secret-token", expires_in: 3600 }));
    if (url.endsWith("/searchAnalytics/query")) return new Response(JSON.stringify({ rows: rows((body as { dimensions: string[] }).dimensions) }));
    if (url.endsWith("/sitemaps") && init.method === "GET") return new Response(JSON.stringify({ sitemap: [{ path: "http://localhost:3000/sitemap.xml", lastSubmitted: "2026-12-01T00:00:00Z", isSitemapsIndex: true, errors: "0", warnings: "1" }] }));
    if (init.method === "PUT") return new Response(null, { status: 204 });
    return new Response(JSON.stringify({ error: { message: "nope" } }), { status: 404 });
  }));
});
afterAll(() => { vi.unstubAllGlobals(); delete process.env.GSC_SERVICE_ACCOUNT_JSON; delete process.env.GSC_SITE_URL; });

describe("Search Console service (mocked Google)", () => {
  it("builds the report with KPIs, opportunities and sitemaps", async () => {
    const { getGscReport } = await import("@/lib/admin/gsc");
    const r = await getGscReport({ fresh: true });
    expect(r.state).toBe("ok");
    if (r.state !== "ok") return;
    expect(r.report.totals?.clicks).toBe(100);
    expect(r.report.sitemaps[0]).toMatchObject({ isIndex: true, warnings: 1 });
    expect(r.report.opportunities.some((o) => o.kind === "striking")).toBe(true);
    expect(JSON.stringify(r)).not.toContain("ya29");
    const q = calls.filter((c) => c.url.includes("searchAnalytics"));
    expect(q).toHaveLength(8);
    expect(q[0].url).toContain(encodeURIComponent("https://cs2police.test/"));
    expect(q.every((c) => c.auth === "Bearer ya29.secret-token")).toBe(true);
    expect(calls.filter((c) => c.url.includes("oauth2")).length).toBe(1);
  });

  it("submits sitemaps once a day automatically and records the result", async () => {
    const { submitSitemaps, lastSubmit } = await import("@/lib/admin/gsc");
    const r = await submitSitemaps("auto");
    expect(r).toMatchObject({ trigger: "auto", submitted: ["http://localhost:3000/sitemap.xml"], failed: [] });
    expect(calls.some((c) => c.method === "PUT" && c.url.endsWith("/sitemaps/" + encodeURIComponent("http://localhost:3000/sitemap.xml")))).toBe(true);
    expect((await lastSubmit())?.submitted).toHaveLength(1);
    expect(await submitSitemaps("auto")).toEqual({ skipped: "submitted less than a day ago" });
    expect(await submitSitemaps("manual")).toMatchObject({ trigger: "manual" });
  });

  it("submits only affected files despite the fallback cooldown and skips accepted files on retries", async () => {
    const { submitSitemaps } = await import("@/lib/admin/gsc");
    const result = await submitSitemaps("auto", ["pages","guides","guides"], ["/sitemap.xml","/sitemaps/pages.xml"]);
    expect(result).toMatchObject({ submitted: ["http://localhost:3000/sitemaps/guides.xml"], failed: [] });
  });

  it("reports not configured without a key", async () => {
    const saved = process.env.GSC_SERVICE_ACCOUNT_JSON;
    process.env.GSC_SERVICE_ACCOUNT_JSON = "";
    process.env.GSC_CREDENTIALS_FILE = "/nonexistent/gsc.json";
    const { getGscReport, submitSitemaps } = await import("@/lib/admin/gsc");
    expect(await getGscReport({ fresh: true })).toEqual({ state: "not_configured" });
    expect(await submitSitemaps("auto")).toEqual({ skipped: "Search Console is not configured" });
    process.env.GSC_SERVICE_ACCOUNT_JSON = saved;
    delete process.env.GSC_CREDENTIALS_FILE;
  });
});
