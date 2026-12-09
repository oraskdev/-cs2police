import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.41" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { generateKeyPairSync } from "node:crypto";
import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { integrationStatus } from "@/lib/env";
import { INTEGRATIONS, integrationsSummary, testIntegration } from "@/lib/integrations";
import { clearGscTokenCache, gscReport, newBudget } from "@/lib/gsc";
import { recordProviderOutcome } from "@/lib/usage";
import { invalidateSettings } from "@/lib/settings";
import { PAGE_CUR, PAGE_PREV, QUERY_CUR, QUERY_PREV, dateRows } from "../fixtures/gsc";

const sid = (n: number) => `765611980${String(4100 + n).padStart(8, "0")}`;
const SECRET = "ZZsecretZZ9f8e7d6c5b4a";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const SA_JSON = JSON.stringify({ type: "service_account", client_email: "integ-reader@test.iam.gserviceaccount.com", private_key: privateKey });

const SECRET_VARS = ["STEAM_API_KEY", "STEAMWEBAPI_KEY", "LEETIFY_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "PANDASCORE_API_TOKEN", "RESEND_API_KEY", "DISCORD_BOT_TOKEN", "TELEGRAM_BOT_TOKEN", "NOWPAYMENTS_API_KEY"];
const ALL_VARS = [...SECRET_VARS, "NOWPAYMENTS_IPN_SECRET", "GSC_SERVICE_ACCOUNT_JSON", "GSC_SITE_URL", "GSC_PROPERTY", "DISCORD_APP_ID", "DISCORD_PUBLIC_KEY", "CLARITY_ID", "GTM_ID", "INDEXNOW_KEY"];
const saved: Record<string, string | undefined> = {};
const users: Record<string, User> = {};
const tokens: Record<string, string> = {};

beforeAll(async () => {
  for (const k of ALL_VARS) saved[k] = process.env[k];
  await db.user.deleteMany({ where: { steamId: { in: [1, 2, 3, 4].map(sid) } } });
  const roles: [string, User["role"]][] = [["owner", "OWNER"], ["admin", "ADMIN"], ["support", "SUPPORT"], ["analyst", "ANALYST"]];
  for (const [i, [name, role]] of roles.entries()) {
    users[name] = await db.user.create({ data: { steamId: sid(i + 1), personaName: `integ-test-${name}`, role } });
    tokens[name] = randomToken(32);
    await db.session.create({ data: { tokenHash: sha256(tokens[name]), userId: users[name].id, expiresAt: new Date(Date.now() + 3600_000), mfaVerifiedAt: new Date(), reauthAt: new Date() } });
  }
  await db.gscCache.deleteMany({});
  await db.setting.deleteMany({ where: { key: "flag.gsc" } });
  invalidateSettings();
});

afterEach(() => { vi.unstubAllGlobals(); clearGscTokenCache(); jar.token = undefined; });

afterAll(async () => {
  for (const k of ALL_VARS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  const ids = Object.values(users).map((u) => u.id);
  await db.session.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.gscCache.deleteMany({});
  await db.$disconnect();
});

describe("integrations summary never exposes secret values", () => {
  it("reports configured/missing only, even with every secret set and a failure recorded", async () => {
    for (const k of SECRET_VARS) process.env[k] = `${SECRET}-${k}`;
    process.env.NOWPAYMENTS_IPN_SECRET = `${SECRET}-ipn`;
    process.env.GSC_SERVICE_ACCOUNT_JSON = Buffer.from(SA_JSON).toString("base64");
    process.env.GSC_SITE_URL = "https://example.test/";
    process.env.DISCORD_PUBLIC_KEY = "a".repeat(64);
    await recordProviderOutcome("telegram", false, 401, `telegram failed https://api.telegram.org/bot123456:${SECRET}/getMe key=${SECRET}`);
    const list = await integrationsSummary();
    const text = JSON.stringify(list) + JSON.stringify(integrationStatus());
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("BEGIN PRIVATE KEY");
    expect(text).not.toContain("integ-reader@");
    expect(list.map((i) => i.id)).toEqual(INTEGRATIONS.map((i) => i.id));
    const tg = list.find((i) => i.id === "telegram")!;
    expect(tg.status).toBe("configured");
    expect(tg.last.status).toBe(401);
    expect(tg.last.error).toContain("[redacted]");
    expect(list.find((i) => i.id === "gsc")!.status).toBe("configured");
    for (const i of list) for (const v of i.vars) expect(["configured", "missing", "invalid"]).toContain(v.state);
  });

  it("flags malformed values as invalid without echoing them", async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = `not-a-key-${SECRET}`;
    process.env.GTM_ID = `bad-${SECRET}`;
    const list = await integrationsSummary();
    expect(JSON.stringify(list)).not.toContain(SECRET);
    expect(list.find((i) => i.id === "gsc")!.status).toBe("invalid");
    expect(list.find((i) => i.id === "gtm")!.status).toBe("invalid");
    delete process.env.GTM_ID;
  });

  it("connection test results contain no secret, even when the error text carries the URL", async () => {
    process.env.STEAM_API_KEY = `${SECRET}-steam`;
    process.env.TELEGRAM_BOT_TOKEN = `123456:${SECRET}`;
    const seen: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      seen.push(url);
      if (url.includes("telegram")) throw new Error(`connect ECONNREFUSED ${url}`);
      return new Response(JSON.stringify({ response: { players: [{ personaname: SECRET }] } }), { status: 200 });
    }));
    const steam = await testIntegration("steam");
    expect(steam).toMatchObject({ ok: true, status: 200 });
    expect(seen[0]).toContain("GetPlayerSummaries");
    const tg = await testIntegration("telegram");
    expect(tg?.ok).toBe(false);
    expect(JSON.stringify([steam, tg])).not.toContain(SECRET);
    expect(await testIntegration("steamwebapi")).toBeNull(); // quota-consuming: no test offered
    const row = await db.providerStatus.findUnique({ where: { provider: "telegram" } });
    expect(JSON.stringify(row)).not.toContain(SECRET);
  });
});

describe("POST /api/admin/integrations/test", () => {
  const req = (body: unknown, origin = "http://localhost:3000") => new NextRequest("http://localhost:3000/api/admin/integrations/test", { method: "POST", headers: { origin, "content-type": "application/json", "x-forwarded-for": "203.0.113.41" }, body: JSON.stringify(body) });
  const ctx = { params: Promise.resolve({}) };

  it("requires a session, the same origin and an owner/admin role", async () => {
    const { POST } = await import("@/app/api/admin/integrations/test/route");
    expect((await POST(req({ id: "database" }), ctx)).status).toBe(401);
    jar.token = tokens.owner;
    const cross = await POST(req({ id: "database" }, "https://evil.example"), ctx);
    expect(cross.status).toBe(403);
    expect((await cross.json()).code).toBe("csrf");
    const noOrigin = new NextRequest("http://localhost:3000/api/admin/integrations/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "database" }) });
    expect((await POST(noOrigin, ctx)).status).toBe(403);
    for (const role of ["support", "analyst"]) {
      jar.token = tokens[role];
      const r = await POST(req({ id: "database" }), ctx);
      expect(r.status, role).toBe(403);
      expect((await r.json()).code).toBe("forbidden");
    }
  });

  it("runs the read-only test for admin and owner, audits it and validates input", async () => {
    const { POST } = await import("@/app/api/admin/integrations/test/route");
    for (const role of ["admin", "owner"]) {
      jar.token = tokens[role];
      const r = await POST(req({ id: "database" }), ctx);
      expect(r.status, role).toBe(200);
      expect(await r.json()).toMatchObject({ id: "database", ok: true });
      expect(await db.auditLog.count({ where: { action: "integration.test", subjectId: "database", actorId: users[role].id } })).toBe(1);
    }
    jar.token = tokens.admin;
    expect((await POST(req({ id: "nope" }), ctx)).status).toBe(404);
    expect((await POST(req({ id: "steamwebapi" }), ctx)).status).toBe(400);
    expect((await POST(req({ id: "../x" }), ctx)).status).toBe(400);
  });
});

describe("Search Console report", () => {
  type Body = { startDate: string; endDate: string; dimensions: string[]; dataState: string };
  const now = new Date("2026-12-09T12:00:00Z"); // current 7-day period: 12-02..12-08, previous: 11-25..12-01
  function stub(status = 200) {
    const calls: Body[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.startsWith("https://oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "ya29.x", expires_in: 3600 }), { status: 200 });
      if (status !== 200) return new Response(JSON.stringify({ error: { code: status } }), { status });
      const b = JSON.parse(String(init.body)) as Body;
      calls.push(b);
      const dim = b.dimensions[0];
      const prev = b.endDate === "2026-12-01";
      const data = dim === "date" ? dateRows("2026-11-25", 14, b.dataState === "final" ? 3 : 0)
        : dim === "query" ? (prev ? QUERY_PREV : QUERY_CUR)
        : dim === "page" ? (prev ? PAGE_PREV : PAGE_CUR)
        : dim === "country" ? { rows: [{ keys: ["deu"], clicks: 4, impressions: 40, ctr: 0.1, position: 5 }] }
        : { rows: [{ keys: ["DESKTOP"], clicks: 9, impressions: 90, ctr: 0.1, position: 5 }] };
      return new Response(JSON.stringify(data), { status: 200 });
    }));
    return calls;
  }

  it("builds totals, trend, preliminary days and opportunities within the call budget, then serves from cache", async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = SA_JSON;
    process.env.GSC_SITE_URL = "https://example.test";
    await db.gscCache.deleteMany({});
    const calls = stub();
    const r = await gscReport(7, now);
    expect(r.state).toBe("ok");
    if (r.state !== "ok") return;
    expect(r.property).toBe("https://example.test/");
    expect(r.periods).toEqual({ cur: { start: "2026-12-02", end: "2026-12-08" }, prev: { start: "2026-11-25", end: "2026-12-01" } });
    expect(calls).toHaveLength(8);
    expect(r.calls).toMatchObject({ live: 8, max: 8 });
    expect(calls.filter((c) => c.dataState === "final")).toHaveLength(1);
    expect(r.preliminary).toEqual(["2026-12-06", "2026-12-07", "2026-12-08"]);
    expect(r.trend).toHaveLength(7);
    expect(r.trend.filter((t) => t.preliminary).map((t) => t.date)).toEqual(r.preliminary);
    expect(r.trendPrev[0].date).toBe("2026-11-25");
    // Day i of the fixture has 10+i clicks: current = days 7..13, previous = days 0..6.
    expect(r.totals.cur.clicks).toBe([7, 8, 9, 10, 11, 12, 13].reduce((a, i) => a + 10 + i, 0));
    expect(r.totals.prev.clicks).toBe([0, 1, 2, 3, 4, 5, 6].reduce((a, i) => a + 10 + i, 0));
    expect(r.totals.curFinal?.clicks).toBe([7, 8, 9, 10].reduce((a, i) => a + 10 + i, 0));
    expect(r.opportunities.newQueries.map((q) => q.key)).toEqual(["new query only now"]);
    expect(r.opportunities.declining[0].key).toBe("https://example.test/crosshair");
    expect(r.top.devices[0].key).toBe("DESKTOP");

    const again = stub();
    const r2 = await gscReport(7, now);
    expect(again).toHaveLength(0);
    expect(r2.state === "ok" && r2.calls.live).toBe(0);
  });

  it("enforces the per-view budget and shows the HTTP status on errors after a single call", async () => {
    process.env.GSC_SERVICE_ACCOUNT_JSON = SA_JSON;
    process.env.GSC_SITE_URL = "https://example.test/";
    await db.gscCache.deleteMany({});
    const calls = stub();
    const r = await gscReport(28, now, newBudget(3));
    expect(calls).toHaveLength(3);
    expect(r.state === "ok" && r.warnings.some((w) => w.includes("per-view limit"))).toBe(true);

    await db.gscCache.deleteMany({});
    clearGscTokenCache();
    const f = vi.fn(async (url: string) => (url.includes("oauth2") ? new Response(JSON.stringify({ access_token: "ya29.x", expires_in: 3600 }), { status: 200 }) : new Response("{}", { status: 403 })));
    vi.stubGlobal("fetch", f);
    const e = await gscReport(90, now);
    expect(e).toMatchObject({ state: "error", status: 403 });
    expect(f.mock.calls.filter((c) => String(c[0]).includes("searchAnalytics"))).toHaveLength(1);
  });

  it("reports unconfigured and switched-off states without calling Google", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    delete process.env.GSC_SERVICE_ACCOUNT_JSON;
    expect((await gscReport(28, now)).state).toBe("unconfigured");
    process.env.GSC_SERVICE_ACCOUNT_JSON = SA_JSON;
    delete process.env.GSC_SITE_URL;
    expect((await gscReport(28, now)).state).toBe("unconfigured");
    await db.setting.upsert({ where: { key: "flag.gsc" }, create: { key: "flag.gsc", value: false }, update: { value: false } });
    invalidateSettings();
    expect((await gscReport(28, now)).state).toBe("disabled");
    await db.setting.deleteMany({ where: { key: "flag.gsc" } });
    invalidateSettings();
    expect(f).not.toHaveBeenCalled();
  });
});
