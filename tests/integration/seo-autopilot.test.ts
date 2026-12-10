import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/gsc", async (orig) => ({ ...(await orig<typeof import("@/lib/admin/gsc")>()), gscClient: async () => null }));

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { autopilotOverview, runAutopilot, syncUrls } from "@/lib/seo-autopilot";

const wipe = async () => { await db.seoAction.deleteMany({}); await db.seoUrlStatus.deleteMany({}); await db.setting.deleteMany({ where: { key: "seo.autopilot.last" } }); };
beforeAll(wipe);
afterAll(wipe);

describe("SEO autopilot lifecycle", () => {
  it("syncs every sitemap URL and marks key pages", async () => {
    const r = await syncUrls();
    expect(r.total).toBeGreaterThan(50);
    const home = await db.seoUrlStatus.findUnique({ where: { url: `${env.origin}/` } });
    expect(home?.important).toBe(true);
    expect((await db.seoUrlStatus.findUnique({ where: { url: `${env.origin}/report-now` } }))?.important).toBe(true);
  });

  it("opens an action once, auto-resolves it when fixed, and never reopens a dismissed one", async () => {
    const url = `${env.origin}/report-now`;
    await db.seoUrlStatus.update({ where: { url }, data: { httpStatus: 200, title: "Report a CS2 player: free report preparation", description: "x".repeat(130), h1Count: 1, noindex: false, canonical: url, auditedAt: new Date(), verdict: "NEUTRAL", coverageState: "URL is unknown to Google", inspectedAt: new Date() } });
    const first = await runAutopilot();
    expect(first.gsc).toBe("not_configured");
    const a = await db.seoAction.findUnique({ where: { key: "undiscovered:/report-now" } });
    expect(a).toMatchObject({ status: "OPEN", severity: "high" });

    await runAutopilot();
    expect(await db.seoAction.count({ where: { key: "undiscovered:/report-now" } })).toBe(1);

    await db.seoUrlStatus.update({ where: { url }, data: { verdict: "PASS", coverageState: "Submitted and indexed" } });
    const third = await runAutopilot();
    expect(third.resolved).toBeGreaterThanOrEqual(1);
    expect((await db.seoAction.findUnique({ where: { key: "undiscovered:/report-now" } }))?.status).toBe("RESOLVED");

    await db.seoUrlStatus.update({ where: { url }, data: { verdict: "NEUTRAL", coverageState: "URL is unknown to Google" } });
    await runAutopilot();
    expect((await db.seoAction.findUnique({ where: { key: "undiscovered:/report-now" } }))?.status).toBe("OPEN");

    await db.seoAction.update({ where: { key: "undiscovered:/report-now" }, data: { status: "DISMISSED", resolvedAt: new Date() } });
    await runAutopilot();
    expect((await db.seoAction.findUnique({ where: { key: "undiscovered:/report-now" } }))?.status).toBe("DISMISSED");
  });

  it("overview counts what is stored", async () => {
    const o = await autopilotOverview();
    expect(o.stats.urls).toBeGreaterThan(50);
    expect(o.stats.inspected).toBe(1);
    expect(o.last?.gsc).toBe("not_configured");
  });

  it("pages actions and coverage while counting every match", async () => {
    const paths = Array.from({ length: 28 }, (_, i) => `/qa/paged-${String(i).padStart(2, "0")}`);
    await db.seoUrlStatus.createMany({ data: paths.map((path, i) => ({
      path, url: env.origin + path, verdict: "PASS", coverageState: i % 2 ? "PASS" : null,
    })) });
    await db.seoAction.createMany({ data: paths.map((path, i) => ({
      path, key: path, kind: "qa", severity: i === 27 ? "high" : "low", title: path, detail: path,
    })) });
    const first = await autopilotOverview({ kind: "qa", cov: "PASS" });
    expect(first.actions).toHaveLength(25);
    expect(first.actions[0].severity).toBe("high");
    expect(first.actionTotal).toBe(28);
    expect(first.coverageTotal).toBe(28);
    expect(first.covRows).toHaveLength(25);
    const next = await autopilotOverview({ kind: "qa", cov: "PASS", page: "2", covPage: "2" });
    expect(next.actions).toHaveLength(3);
    expect(next.covRows).toHaveLength(3);
    expect(new Set([...first.covRows, ...next.covRows].map((r) => r.url)).size).toBe(28);
  });
});
