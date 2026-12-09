import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/gsc", async (orig) => ({ ...(await orig<typeof import("@/lib/admin/gsc")>()), gscClient: async () => null }));

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { OverrideError, applyOverride, proposeOverride, reconcileOverrides, rejectOverride, rollbackOverride } from "@/lib/seo-overrides";

const P = "/vac-ban-checker", P2 = "/steam-profile-checker";
const D = "Check whether a Steam account has VAC, game or community bans on record, using Steam's public data. Free, no sign-in.";
const wipe = async () => { await db.seoOverride.deleteMany({}); await db.seoAction.deleteMany({}); await db.seoUrlStatus.deleteMany({}); };
beforeAll(async () => {
  await wipe();
  const base = { inSitemap: true, important: true, httpStatus: 200, h1Count: 1, noindex: false };
  await db.seoUrlStatus.create({ data: { ...base, url: `${env.origin}${P}`, path: P, title: "VAC ban checker | CS2Police", description: "Old description of the VAC ban checker page, long enough to be a real meta description here." } });
  await db.seoUrlStatus.create({ data: { ...base, url: `${env.origin}${P2}`, path: P2, title: "Steam profile checker for CS2 players | CS2Police", description: "Profile checker description that is long enough to pass the checks for a real meta description." } });
});
afterAll(wipe);

describe("SEO change lifecycle", () => {
  it("rejects changes that fail the gate, target unknown pages or duplicate another page", async () => {
    await expect(proposeOverride({ path: P, title: "short", description: D, source: "manual" })).rejects.toBeInstanceOf(OverrideError);
    await expect(proposeOverride({ path: "/not-in-sitemap", title: "A perfectly fine title for a page", description: D, source: "manual" })).rejects.toThrow(/sitemap/);
    await expect(proposeOverride({ path: P, title: "Steam profile checker for CS2 players", description: D, source: "manual" })).rejects.toThrow(/Another page/);
  });

  it("proposes, applies, confirms live, then rolls back with history", async () => {
    const o = await proposeOverride({ path: P, title: "VAC ban checker: look up any Steam account", description: D, source: "manual", createdBy: "u1" });
    expect(o).toMatchObject({ status: "PROPOSED", prevTitle: "VAC ban checker | CS2Police" });
    const a = await applyOverride(o.id);
    expect(a.status).toBe("APPLIED");

    // Live page not updated yet: stays APPLIED.
    await reconcileOverrides({ autoApply: false, perWeek: 3, pages: [] });
    expect((await db.seoOverride.findUnique({ where: { id: o.id } }))?.status).toBe("APPLIED");

    // The audit sees the new title after the apply: LIVE with an evaluation date.
    await db.seoUrlStatus.update({ where: { url: `${env.origin}${P}` }, data: { title: "VAC ban checker: look up any Steam account", auditedAt: new Date(Date.now() + 1000) } });
    await reconcileOverrides({ autoApply: false, perWeek: 3, pages: [] });
    const live = await db.seoOverride.findUniqueOrThrow({ where: { id: o.id } });
    expect(live.status).toBe("LIVE");
    expect(live.evaluateAfter!.getTime()).toBeGreaterThan(Date.now() + 27 * 86_400_000);

    // Due for evaluation with a clear CTR drop: rolled back automatically.
    await db.seoOverride.update({ where: { id: o.id }, data: { evaluateAfter: new Date(Date.now() - 1000), baseline: { clicks: 20, impressions: 400, ctr: 0.05, position: 9, from: "a", to: "b" } } });
    const notes = await reconcileOverrides({ autoApply: false, perWeek: 3, pages: [{ path: P, clicks: 8, impressions: 400, ctr: 0.02, position: 9 }] });
    expect(notes.join(" ")).toMatch(/Rolled back/);
    const rb = await db.seoOverride.findUniqueOrThrow({ where: { id: o.id } });
    expect(rb.status).toBe("ROLLED_BACK");
    expect(rb.reason).toMatch(/Automatic rollback/);
    await expect(rollbackOverride(o.id, "again")).rejects.toBeInstanceOf(OverrideError);
  });

  it("applying a newer change replaces the older one; reject keeps history", async () => {
    const a = await proposeOverride({ path: P2, title: "Steam profile checker: bans, level and age", description: D.replace("VAC", "any"), source: "manual" });
    await applyOverride(a.id);
    const b = await proposeOverride({ path: P2, title: "Check a Steam profile: bans, level and age", description: D.replace("VAC", "all"), source: "manual" });
    await applyOverride(b.id);
    expect((await db.seoOverride.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("ROLLED_BACK");
    const c = await proposeOverride({ path: P2, title: "Steam profile lookup for CS2 players", description: D.replace("VAC", "known"), source: "manual" });
    await rejectOverride(c.id, "not better");
    expect((await db.seoOverride.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("REJECTED");
  });

  it("auto-apply only uses vetted suggestions, respects the weekly cap and never touches a recently rolled-back page", async () => {
    await db.seoAction.create({ data: { key: "lowctr:/vac-ban-checker", kind: "low_ctr", severity: "medium", path: P, title: "Low CTR", detail: "", data: { suggestion: { title: "Free VAC ban lookup for Steam accounts", description: D } } } });
    let notes = await reconcileOverrides({ autoApply: true, perWeek: 3, pages: [] });
    expect(notes.join(" ")).not.toMatch(/Auto-applied/); // P was rolled back in the last 60 days
    await db.seoOverride.updateMany({ where: { path: P }, data: { rolledBackAt: new Date(Date.now() - 61 * 86_400_000) } });
    notes = await reconcileOverrides({ autoApply: true, perWeek: 0, pages: [] });
    expect(notes.join(" ")).not.toMatch(/Auto-applied/); // cap 0
    notes = await reconcileOverrides({ autoApply: true, perWeek: 3, pages: [] });
    expect(notes.join(" ")).toMatch(/Auto-applied/);
    expect(await db.seoOverride.count({ where: { path: P, source: "auto", status: "APPLIED" } })).toBe(1);
  });
});
