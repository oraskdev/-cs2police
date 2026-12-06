import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import type { User } from "@prisma/client";

// Nothing here needs the network: provider keys are removed so any accidental lookup would take its "unavailable" path.
delete process.env.STEAM_API_KEY;
delete process.env.RESEND_API_KEY;

import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { HttpError } from "@/lib/session";
import { deleteAccount, exportUserData } from "@/lib/account";
import {
  WIDGET_LOADS_PER_IP_PER_MIN, WIDGET_MAX_PER_USER, WIDGET_OTHER_HOST, WIDGET_REF_HOSTS_PER_DAY,
  adminListWidgets, adminSetWidgetDisabled, adminWidgetKpis, createWidget, deleteWidget, getWidget, listWidgets, recordWidgetLoad, resolveWidget, updateWidget,
} from "@/lib/widgets";
import { WIDGET_ID_RE } from "@/lib/widget-snippets";
import { API_KEY_MAX_PER_USER, API_KEY_RE, adminListApiKeys, adminRevokeApiKey, createApiKey, listApiKeys, revokeApiKey } from "@/lib/apikeys";
import { API_V1_LIMIT_PER_DAY, API_V1_LIMIT_PER_MIN, ATTRIBUTION } from "@/lib/api-v1/core";
import { GET as toolsGET, OPTIONS as toolsOPTIONS } from "@/app/api/v1/tools/route";
import { GET as steamidGET } from "@/app/api/v1/steamid/route";
import { GET as convertGET, OPTIONS as convertOPTIONS } from "@/app/api/v1/sensitivity/convert/route";
import { GET as gamesGET } from "@/app/api/v1/sensitivity/games/route";
import { GET as edpiGET } from "@/app/api/v1/edpi/route";
import { GET as cm360GET } from "@/app/api/v1/cm360/route";
import { GET as commandsGET } from "@/app/api/v1/commands/route";
import { GET as commandGET } from "@/app/api/v1/commands/[name]/route";
import { ALL_TOOLS, LIVE_TOOLS } from "@/tools/registry";
import { EMBEDDABLE } from "@/tools/embeddable";
import { COMMANDS } from "@/content/commands";

// Synthetic accounts only.
const SID = { a: "76561198000107101", b: "76561198000107102", suspended: "76561198000107103", limit: "76561198000107104", gone: "76561198000107105" };
let A: User, B: User, SUSPENDED: User, LIMIT: User, GONE: User;

async function cleanup() {
  const users = await db.user.findMany({ where: { OR: [{ steamId: { in: Object.values(SID) } }, { personaName: { startsWith: "wapi-test-" } }] }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (!ids.length) return;
  const widgets = await db.widget.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  const keys = await db.apiKey.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  const rlKeys = [...widgets.map((w) => `wl:${w.id}:`), ...keys.flatMap((k) => [`apiv1:m:${k.id}`]), ...ids.map((id) => `apikey-create:${id}`)];
  for (const k of rlKeys) await db.rateLimit.deleteMany({ where: { key: { startsWith: k } } });
  await db.widget.deleteMany({ where: { userId: { in: ids } } });
  await db.apiKey.deleteMany({ where: { userId: { in: ids } } });
  await db.session.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

const mkUser = (steamId: string, name: string, extra: Partial<User> = {}) =>
  db.user.create({ data: { steamId, personaName: `wapi-test-${name}`, profileUrl: `https://steamcommunity.com/profiles/${steamId}`, ...(extra as object) } });

async function rejects(p: Promise<unknown>, status: number, code?: string) {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(HttpError);
  expect((e as HttpError).status).toBe(status);
  if (code) expect((e as HttpError).code).toBe(code);
}

const today = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
const ip = (n: number) => `203.0.113.${n}`;

type Handler = (req: NextRequest, ctx: { params: Promise<never> }) => Promise<Response>;
/** Calls a route handler the way Next.js does. A session cookie is always sent to prove it is ignored. */
async function call(handler: unknown, path: string, opts: { key?: string | null; headers?: Record<string, string>; params?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { origin: "https://some-other-site.example", cookie: "cs2p_session=not-a-real-session-token-000000000000", ...(opts.headers ?? {}) };
  if (opts.key) headers.authorization = `Bearer ${opts.key}`;
  const res = await (handler as Handler)(new NextRequest(`http://localhost:3000${path}`, { headers }), { params: Promise.resolve(opts.params ?? {}) as Promise<never> });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: (text ? JSON.parse(text) : null) as Record<string, any> | null };
}

beforeAll(async () => {
  await cleanup();
  A = await mkUser(SID.a, "alpha");
  B = await mkUser(SID.b, "bravo");
  SUSPENDED = await mkUser(SID.suspended, "suspended", { state: "SUSPENDED", suspendedReason: "test" });
  LIMIT = await mkUser(SID.limit, "limit");
  GONE = await mkUser(SID.gone, "gone");
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

/* ─────────────────────────────── Widgets ─────────────────────────────── */

describe("widgets: create, limits, ownership", () => {
  it("creates a widget with a W- public id and a normalised domain", async () => {
    const w = await createWidget(A, { toolSlug: "cs2-sensitivity-converter", name: "  Team site sidebar  ", siteDomain: "https://www.Example.org/tools" });
    expect(w.publicId).toMatch(WIDGET_ID_RE);
    expect(w).toMatchObject({ userId: A.id, toolSlug: "cs2-sensitivity-converter", name: "Team site sidebar", siteDomain: "example.org", disabledAt: null });
    const list = await listWidgets(A.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ publicId: w.publicId, toolName: "CS2 Sensitivity Converter", stats: { total: 0, hosts: [], lastDay: null } });
  });

  it("refuses tools that are not embeddable, bad names and bad domains", async () => {
    for (const slug of ["steam-profile-checker", "report-cs2-player", "vac-ban-checker", "cs2-ban-tracker", "cs2-inventory-lookup", "faceit-stats", "no-such-tool", ""]) {
      await rejects(createWidget(A, { toolSlug: slug, name: "x widget" }), 400, "not_embeddable");
    }
    await rejects(createWidget(A, { toolSlug: "edpi-calculator", name: "x" }), 400, "validation");
    await rejects(createWidget(A, { toolSlug: "edpi-calculator", name: "a".repeat(61) }), 400, "validation");
    await rejects(createWidget(A, { toolSlug: "edpi-calculator", name: "ok name", siteDomain: "not a domain" }), 400, "bad_domain");
    expect(await db.widget.count({ where: { userId: A.id } })).toBe(1);
  });

  it("suspended accounts cannot create widgets", async () => {
    await rejects(createWidget(SUSPENDED, { toolSlug: "edpi-calculator", name: "nope" }), 403, "account_inactive");
    expect(await db.widget.count({ where: { userId: SUSPENDED.id } })).toBe(0);
  });

  it(`stops at ${WIDGET_MAX_PER_USER} widgets per account`, async () => {
    for (let i = 0; i < WIDGET_MAX_PER_USER; i++) await createWidget(LIMIT, { toolSlug: EMBEDDABLE[i % EMBEDDABLE.length], name: `widget ${i + 1}` });
    await rejects(createWidget(LIMIT, { toolSlug: "edpi-calculator", name: "one too many" }), 409, "limit");
    expect(await db.widget.count({ where: { userId: LIMIT.id } })).toBe(WIDGET_MAX_PER_USER);
    // Deleting one frees a slot.
    const [first] = await listWidgets(LIMIT.id);
    await deleteWidget(LIMIT.id, first.publicId);
    await expect(createWidget(LIMIT, { toolSlug: "edpi-calculator", name: "fits again" })).resolves.toBeTruthy();
  });

  it("another account cannot read, rename or delete someone else's widget (404)", async () => {
    const [mine] = await listWidgets(A.id);
    await rejects(getWidget(B.id, mine.publicId), 404, "not_found");
    await rejects(updateWidget(B.id, mine.publicId, { name: "hijacked" }), 404, "not_found");
    await rejects(deleteWidget(B.id, mine.publicId), 404, "not_found");
    await rejects(getWidget(A.id, "W-ZZZZZZZZZZ"), 404, "not_found");
    await rejects(getWidget(A.id, "'; DROP TABLE"), 404, "not_found");
    expect((await listWidgets(B.id))).toHaveLength(0);
    expect((await getWidget(A.id, mine.publicId)).name).toBe("Team site sidebar");
  });

  it("the owner can rename and change or clear the domain", async () => {
    const [mine] = await listWidgets(A.id);
    const r = await updateWidget(A.id, mine.publicId, { name: "Renamed widget", siteDomain: "Blog.Example.net" });
    expect(r).toMatchObject({ name: "Renamed widget", siteDomain: "blog.example.net" });
    expect((await updateWidget(A.id, mine.publicId, { siteDomain: "" })).siteDomain).toBeNull();
    expect((await updateWidget(A.id, mine.publicId, {})).name).toBe("Renamed widget");
    await rejects(updateWidget(A.id, mine.publicId, { name: "" }), 400, "validation");
  });
});

describe("widgets: resolving the ?w= parameter", () => {
  it("is active only for an enabled widget on its own tool", async () => {
    const [mine] = await listWidgets(A.id);
    const ok = await resolveWidget(mine.publicId, "cs2-sensitivity-converter");
    expect(ok.state).toBe("active");
    expect(await resolveWidget(mine.publicId, "edpi-calculator")).toEqual({ state: "inactive", reason: "wrong_tool" });
    expect(await resolveWidget("W-ZZZZZZZZZZ", "cs2-sensitivity-converter")).toEqual({ state: "inactive", reason: "unknown" });
    for (const junk of ["", "w-abc", "W-123", "<script>", "W-ABCDEFGHJK' OR 1=1"]) expect(await resolveWidget(junk, "cs2-sensitivity-converter")).toEqual({ state: "inactive", reason: "unknown" });
  });

  it("a widget disabled by staff is inactive, shows the reason to its owner, and can be re-enabled", async () => {
    const w = await createWidget(B, { toolSlug: "edpi-calculator", name: "bravo widget" });
    const off = await adminSetWidgetDisabled(w.id, true, "Embedded on a cheat shop");
    expect(off.before.disabledAt).toBeNull();
    expect(off.after.disabledAt).toBeInstanceOf(Date);
    expect(await resolveWidget(w.publicId, "edpi-calculator")).toEqual({ state: "inactive", reason: "disabled" });
    expect(await getWidget(B.id, w.publicId)).toMatchObject({ disabledReason: "Embedded on a cheat shop" });
    await rejects(adminSetWidgetDisabled(w.id, true, "again please"), 409, "already");
    await adminSetWidgetDisabled(w.id, false, "Owner fixed it");
    expect((await resolveWidget(w.publicId, "edpi-calculator")).state).toBe("active");
    expect((await getWidget(B.id, w.publicId)).disabledReason).toBeNull();
    await rejects(adminSetWidgetDisabled("no-such-id", true, "whatever"), 404, "not_found");
  });
});

describe("widgets: load counting", () => {
  it("counts per day per referring host and stores nothing but host and count", async () => {
    const w = await createWidget(A, { toolSlug: "cm-360-calculator", name: "counting" });
    expect(await recordWidgetLoad(w, { referer: "https://Blog.Example.com/post/1?utm=x", ip: ip(1) })).toEqual({ counted: true, refHost: "blog.example.com" });
    expect(await recordWidgetLoad(w, { referer: "https://blog.example.com/post/2", ip: ip(2) })).toMatchObject({ counted: true });
    expect(await recordWidgetLoad(w, { referer: "https://other.example.net/", ip: ip(3) })).toMatchObject({ counted: true, refHost: "other.example.net" });
    expect(await recordWidgetLoad(w, { referer: null, ip: ip(4) })).toEqual({ counted: true, refHost: "" });
    const rows = await db.widgetLoad.findMany({ where: { widgetId: w.id }, orderBy: { refHost: "asc" } });
    expect(rows.map((r) => [r.refHost, r.loads])).toEqual([["", 1], ["blog.example.com", 2], ["other.example.net", 1]]);
    expect(rows.every((r) => r.day.getTime() === today().getTime())).toBe(true);
    expect(Object.keys(rows[0]).sort()).toEqual(["day", "loads", "refHost", "widgetId"]);
    const v = await getWidget(A.id, w.publicId);
    expect(v.stats.total).toBe(4);
    expect(v.stats.hosts[0]).toEqual({ host: "blog.example.com", loads: 2 });
    expect(v.stats.lastDay).toBe(new Date().toISOString().slice(0, 10));
  });

  it("does not count loads framed by our own site (dashboard preview)", async () => {
    const w = await createWidget(A, { toolSlug: "mouse-dpi-converter", name: "own site" });
    expect(await recordWidgetLoad(w, { referer: "http://localhost:3000/dashboard?tab=widgets", ip: ip(5) })).toEqual({ counted: false, why: "own_site" });
    expect(await db.widgetLoad.count({ where: { widgetId: w.id } })).toBe(0);
    expect((await getWidget(A.id, w.publicId)).stats.total).toBe(0);
  });

  it(`counts at most ${WIDGET_LOADS_PER_IP_PER_MIN} loads per address per widget per minute`, async () => {
    const w = await createWidget(A, { toolSlug: "cs2-float-calculator", name: "rate limited" });
    const other = await createWidget(A, { toolSlug: "cs2-float-calculator", name: "rate limited 2" });
    const results = [];
    for (let i = 0; i < WIDGET_LOADS_PER_IP_PER_MIN + 5; i++) results.push(await recordWidgetLoad(w, { referer: "https://spam.example/", ip: ip(9) }));
    expect(results.filter((r) => r.counted)).toHaveLength(WIDGET_LOADS_PER_IP_PER_MIN);
    expect(results.at(-1)).toEqual({ counted: false, why: "rate_limited" });
    expect((await db.widgetLoad.findMany({ where: { widgetId: w.id } })).map((r) => r.loads)).toEqual([WIDGET_LOADS_PER_IP_PER_MIN]);
    // The limit is per address and per widget: another visitor, or the same visitor on another widget, still counts.
    expect((await recordWidgetLoad(w, { referer: "https://spam.example/", ip: ip(10) })).counted).toBe(true);
    expect((await recordWidgetLoad(other, { referer: "https://spam.example/", ip: ip(9) })).counted).toBe(true);
    // No raw address is stored anywhere in the limiter keys.
    const keys = await db.rateLimit.findMany({ where: { key: { startsWith: `wl:${w.id}:` } } });
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => !k.key.includes("203.0.113."))).toBe(true);
  });

  it(`caps distinct referring hosts at ${WIDGET_REF_HOSTS_PER_DAY} per widget per day; the rest go under "other"`, async () => {
    const w = await createWidget(A, { toolSlug: "cs2-frame-time-calculator", name: "host cap" });
    for (let i = 0; i < WIDGET_REF_HOSTS_PER_DAY + 7; i++) {
      const r = await recordWidgetLoad(w, { referer: `https://site-${i}.example/`, ip: `198.51.100.${i}` });
      expect(r.counted).toBe(true);
      expect(r.refHost).toBe(i < WIDGET_REF_HOSTS_PER_DAY ? `site-${i}.example` : WIDGET_OTHER_HOST);
    }
    // A host that already has a row today keeps counting under its own name after the cap is reached.
    expect((await recordWidgetLoad(w, { referer: "https://site-3.example/x", ip: "198.51.100.200" })).refHost).toBe("site-3.example");
    const rows = await db.widgetLoad.findMany({ where: { widgetId: w.id } });
    expect(rows).toHaveLength(WIDGET_REF_HOSTS_PER_DAY + 1);
    expect(rows.find((r) => r.refHost === WIDGET_OTHER_HOST)?.loads).toBe(7);
    expect(rows.reduce((s, r) => s + r.loads, 0)).toBe(WIDGET_REF_HOSTS_PER_DAY + 8);
  });

  it("only the last 30 days are reported and deleting a widget removes its counts", async () => {
    const w = await createWidget(A, { toolSlug: "steamid-converter", name: "history" });
    const d = (n: number) => new Date(today().getTime() - n * 86400_000);
    await db.widgetLoad.createMany({ data: [{ widgetId: w.id, day: d(0), refHost: "a.example", loads: 3 }, { widgetId: w.id, day: d(29), refHost: "a.example", loads: 5 }, { widgetId: w.id, day: d(30), refHost: "a.example", loads: 100 }, { widgetId: w.id, day: d(90), refHost: "old.example", loads: 1000 }] });
    const v = await getWidget(A.id, w.publicId);
    expect(v.stats).toMatchObject({ total: 8, hosts: [{ host: "a.example", loads: 8 }] });
    expect((await getWidget(A.id, w.publicId, 7)).stats.total).toBe(3);
    await deleteWidget(A.id, w.publicId);
    expect(await db.widgetLoad.count({ where: { widgetId: w.id } })).toBe(0);
    expect(await resolveWidget(w.publicId, "steamid-converter")).toEqual({ state: "inactive", reason: "unknown" });
  });

  it("admin KPIs and list reflect the same real numbers", async () => {
    const mine = (await db.widget.findMany({ where: { userId: A.id } })).map((w) => w.id);
    const sum = (await db.widgetLoad.aggregate({ where: { widgetId: { in: mine }, day: { gte: new Date(today().getTime() - 29 * 86400_000) } }, _sum: { loads: true } }))._sum.loads ?? 0;
    const kpi = await adminWidgetKpis();
    expect(kpi.widgets).toBeGreaterThanOrEqual(mine.length);
    expect(kpi.loads30).toBeGreaterThanOrEqual(sum);
    expect(kpi.active7).toBeGreaterThanOrEqual(3);
    expect(kpi.topHosts.length).toBeGreaterThan(0);
    const byHost = await adminListWidgets({ host: "blog.example.com" }, { skip: 0, take: 50 });
    expect(byHost.rows.map((r) => r.name)).toContain("counting");
    expect(byHost.rows.find((r) => r.name === "counting")).toMatchObject({ loads30: 4, loads7: 4, topHost: "blog.example.com", owner: { id: A.id, steamId: SID.a } });
    const quiet = await adminListWidgets({ status: "noloads", q: "own site" }, { skip: 0, take: 50 });
    expect(quiet.rows.map((r) => r.name)).toEqual(["own site"]);
    const active = await adminListWidgets({ status: "active7", sort: "loads" }, { skip: 0, take: 500 });
    expect(active.rows.every((r) => r.loads7 > 0)).toBe(true);
    for (let i = 1; i < active.rows.length; i++) expect(active.rows[i - 1].loads30).toBeGreaterThanOrEqual(active.rows[i].loads30);
  });
});

/* ─────────────────────────────── API keys ─────────────────────────────── */

let KEY = "";
let KEY_ID = "";

describe("API keys", () => {
  it("returns the key once and stores only its hash and a display prefix", async () => {
    const { key, view } = await createApiKey(A, "  Discord bot ");
    KEY = key; KEY_ID = view.id;
    expect(key).toMatch(API_KEY_RE);
    expect(view).toMatchObject({ name: "Discord bot", prefix: key.slice(0, 13), revokedAt: null, lastUsedAt: null, requestsTotal: 0, requestsToday: 0 });
    const row = await db.apiKey.findUniqueOrThrow({ where: { id: view.id } });
    expect(row.keyHash).toBe(sha256(key));
    expect(row.prefix).toBe(key.slice(5, 13));
    // The plain key appears in no column of the stored row, and no view or listing carries the key or its hash.
    expect(JSON.stringify(row)).not.toContain(key);
    expect(JSON.stringify(row)).not.toContain(key.slice(5));
    const listed = JSON.stringify(await listApiKeys(A.id));
    expect(listed).not.toContain(key.slice(13));
    expect(listed).not.toContain(row.keyHash);
    expect(JSON.stringify(view)).not.toContain(row.keyHash);
  });

  it(`allows ${API_KEY_MAX_PER_USER} active keys; revoking frees a slot`, async () => {
    const made = [];
    for (let i = 1; i < API_KEY_MAX_PER_USER; i++) made.push(await createApiKey(A, `key ${i + 1}`));
    await rejects(createApiKey(A, "one too many"), 409, "limit");
    await revokeApiKey(A.id, made[0].view.id);
    await expect(createApiKey(A, "replacement")).resolves.toBeTruthy();
    const list = await listApiKeys(A.id);
    expect(list.filter((k) => !k.revokedAt)).toHaveLength(API_KEY_MAX_PER_USER);
    expect(list.filter((k) => k.revokedAt)).toHaveLength(1);
    expect(list.at(-1)?.revokedAt).not.toBeNull(); // active keys are listed first
  });

  it("validates the name, refuses suspended accounts and scopes revoke to the owner", async () => {
    await rejects(createApiKey(B, "x"), 400, "validation");
    await rejects(createApiKey(SUSPENDED, "nope key"), 403, "account_inactive");
    await rejects(revokeApiKey(B.id, KEY_ID), 404, "not_found");
    await rejects(revokeApiKey(A.id, "no-such-key"), 404, "not_found");
    expect((await db.apiKey.findUniqueOrThrow({ where: { id: KEY_ID } })).revokedAt).toBeNull();
    expect(await listApiKeys(B.id)).toHaveLength(0);
  });
});

/* ─────────────────────────────── API v1 over HTTP handlers ─────────────────────────────── */

describe("API v1: authentication", () => {
  it("rejects a missing key with 401 and the standard error shape, even with a session cookie present", async () => {
    const r = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: null });
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: { code: "missing_key", message: expect.any(String) } });
    expect(r.headers.get("www-authenticate")).toMatch(/^Bearer/);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("rejects malformed keys and schemes", async () => {
    const cases: Record<string, string>[] = [
      { authorization: "Bearer" },
      { authorization: "Bearer not-a-key" },
      { authorization: `Basic ${Buffer.from("user:pass").toString("base64")}` },
      { authorization: KEY },
      { authorization: `Bearer ${KEY} extra` },
      { authorization: `Bearer ${KEY.slice(0, -1)}` },
      { authorization: `Bearer ${KEY}x` },
      { authorization: `Bearer ${KEY.replace("cs2p_", "CS2P_")}` },
    ];
    for (const headers of cases) {
      const r = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { headers });
      expect([r.status, r.body?.error.code], JSON.stringify(headers)).toEqual([401, "invalid_key"]);
    }
    // The key is not accepted anywhere but the header.
    expect((await call(edpiGET, `/api/v1/edpi?dpi=800&sens=1.5&key=${KEY}&api_key=${KEY}`)).status).toBe(401);
  });

  it("rejects a well-formed key that does not exist", async () => {
    const unknown = `cs2p_${"A".repeat(43)}`;
    const r = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: unknown });
    expect([r.status, r.body?.error.code]).toEqual([401, "invalid_key"]);
  });

  it("rejects a revoked key, whether revoked by the owner or by staff", async () => {
    const mine = await createApiKey(B, "bravo to revoke");
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: mine.key })).status).toBe(200);
    await revokeApiKey(B.id, mine.view.id);
    const r = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: mine.key });
    expect([r.status, r.body?.error.code]).toEqual([401, "revoked_key"]);

    const staff = await createApiKey(B, "bravo staff revoke");
    const audit = await adminRevokeApiKey(staff.view.id, "Scraping in bulk");
    expect(JSON.stringify(audit)).not.toContain(staff.key.slice(13));
    expect(audit.before.prefix).toBe(staff.key.slice(0, 13));
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: staff.key })).body?.error.code).toBe("revoked_key");
    await rejects(adminRevokeApiKey(staff.view.id, "second time"), 409, "already");
    expect((await listApiKeys(B.id)).find((k) => k.id === staff.view.id)?.revokedReason).toBe("Revoked by staff: Scraping in bulk");
  });

  it("rejects a key whose account is no longer active", async () => {
    const u = await mkUser("76561198000107109", "to-suspend");
    const k = await createApiKey(u, "soon suspended");
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: k.key })).status).toBe(200);
    await db.user.update({ where: { id: u.id }, data: { state: "SUSPENDED" } });
    const r = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: k.key });
    expect([r.status, r.body?.error.code]).toEqual([403, "account_inactive"]);
  });
});

describe("API v1: CORS", () => {
  it("answers the preflight without a key and without redirecting", async () => {
    for (const options of [toolsOPTIONS, convertOPTIONS]) {
      const res = (options as () => Response)();
      expect(res.status).toBe(204);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      expect(res.headers.get("access-control-allow-methods")).toBe("GET, OPTIONS");
      expect(res.headers.get("access-control-allow-headers")).toMatch(/Authorization/);
      expect(res.headers.get("access-control-allow-credentials")).toBeNull();
      expect(res.headers.get("location")).toBeNull();
    }
  });

  it("sends CORS headers on success and on every kind of error, and never allows credentials", async () => {
    const ok = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: KEY });
    const bad = await call(edpiGET, "/api/v1/edpi?dpi=800", { key: KEY });
    const anon = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5");
    for (const r of [ok, bad, anon]) {
      expect(r.headers.get("access-control-allow-origin")).toBe("*");
      expect(r.headers.get("access-control-allow-credentials")).toBeNull();
      expect(r.headers.get("access-control-expose-headers")).toMatch(/X-RateLimit-Remaining/);
      expect(r.headers.get("content-type")).toMatch(/application\/json/);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("set-cookie")).toBeNull();
    }
  });
});

describe("API v1: endpoints", () => {
  it("GET /tools lists live tools with page and embed addresses", async () => {
    const r = await call(toolsGET, "/api/v1/tools", { key: KEY });
    expect(r.status).toBe(200);
    expect(r.body?.attribution).toBe(ATTRIBUTION);
    expect(r.body?.url).toBe("http://localhost:3000/tools");
    expect(r.body?.count).toBe(r.body?.tools.length);
    expect(r.body?.count).toBeLessThanOrEqual(LIVE_TOOLS.length);
    const slugs = r.body?.tools.map((t: { slug: string }) => t.slug) as string[];
    expect(slugs).toContain("edpi-calculator");
    // Only tools that are live in the registry are listed; unavailable and optional-module tools never are.
    const live = new Set(LIVE_TOOLS.map((t) => t.slug));
    expect(slugs.every((s) => live.has(s))).toBe(true);
    for (const t of ALL_TOOLS) if (t.status !== "live") expect(slugs, t.slug).not.toContain(t.slug);
    expect(slugs).not.toContain("faceit-stats");
    // Inventory, lookup and checker tools are never offered as embeds, whatever their status.
    for (const t of r.body?.tools as { slug: string; embeddable: boolean }[]) if (/inventory|faceit|ban|report|lookup|checker/.test(t.slug)) expect(t.embeddable, t.slug).toBe(false);
    const edpi = r.body?.tools.find((t: { slug: string }) => t.slug === "edpi-calculator");
    expect(edpi).toMatchObject({ name: "eDPI Calculator", url: "http://localhost:3000/edpi-calculator", embeddable: true, embedUrl: "http://localhost:3000/embed/edpi-calculator" });
    expect(typeof edpi.description).toBe("string");
    const checker = r.body?.tools.find((t: { slug: string }) => t.slug === "vac-ban-checker");
    expect(checker.embeddable).toBe(false);
    expect(checker.embedUrl).toBeUndefined();
    expect(r.body?.tools.filter((t: { embeddable: boolean }) => t.embeddable).map((t: { slug: string }) => t.slug).sort()).toEqual(slugs.filter((s) => EMBEDDABLE.includes(s)).sort());
  });

  it("GET /steamid converts and validates", async () => {
    const r = await call(steamidGET, "/api/v1/steamid?input=STEAM_1:1:19920550", { key: KEY });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ steamId64: "76561198000106829", steamId3: "[U:1:39841101]", accountId: 39841101, attribution: ATTRIBUTION, url: "http://localhost:3000/steamid-converter" });
    expect(JSON.stringify(r.body)).not.toMatch(/persona|avatar|ban/i);
    const missing = await call(steamidGET, "/api/v1/steamid", { key: KEY });
    expect([missing.status, missing.body?.error.code]).toEqual([400, "missing_parameter"]);
    const bad = await call(steamidGET, "/api/v1/steamid?input=hello%20world", { key: KEY });
    expect([bad.status, bad.body?.error.code]).toEqual([400, "invalid_parameter"]);
    const vanity = await call(steamidGET, `/api/v1/steamid?input=${encodeURIComponent("https://steamcommunity.com/id/somebody")}`, { key: KEY });
    expect([vanity.status, vanity.body?.error.code]).toEqual([422, "vanity_not_supported"]);
  });

  it("GET /sensitivity/games and /sensitivity/convert", async () => {
    const games = await call(gamesGET, "/api/v1/sensitivity/games", { key: KEY });
    expect(games.status).toBe(200);
    expect(games.body?.games.map((g: { id: string }) => g.id)).toEqual(expect.arrayContaining(["cs2", "valorant", "fortnite", "pubg", "overwatch", "apex"]));
    expect(games.body?.attribution).toBe(ATTRIBUTION);

    const r = await call(convertGET, "/api/v1/sensitivity/convert?from=valorant&to=cs2&sens=0.4&dpi=800", { key: KEY });
    expect(r.status).toBe(200);
    // Valorant 0.07°/count against CS2 0.022°/count: 0.4 × 0.07 ÷ 0.022.
    expect(r.body?.to.sensitivity).toBeCloseTo((0.4 * 0.07) / 0.022, 6);
    expect(r.body).toMatchObject({ from: { game: "valorant", sensitivity: 0.4 }, to: { game: "cs2", withinGameRange: true }, dpi: 800, attribution: ATTRIBUTION });
    expect(r.body?.cmPer360).toBeCloseTo((360 / (800 * 0.07 * 0.4)) * 2.54, 2);
    expect(r.body?.url).toBe("http://localhost:3000/valorant-to-cs2-sensitivity");

    for (const [qs, code] of [["from=valorant&to=cs2", "missing_parameter"], ["from=nope&to=cs2&sens=1", "invalid_parameter"], ["from=valorant&to=cs2&sens=abc", "invalid_parameter"], ["from=valorant&to=cs2&sens=500", "invalid_parameter"], ["from=valorant&to=cs2&sens=0.4&dpi=1", "invalid_parameter"]] as const) {
      const e = await call(convertGET, `/api/v1/sensitivity/convert?${qs}`, { key: KEY });
      expect([e.status, e.body?.error.code], qs).toEqual([400, code]);
      expect(typeof e.body?.error.message).toBe("string");
      expect(e.body?.attribution).toBeUndefined();
    }
  });

  it("GET /edpi and /cm360", async () => {
    const e = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: KEY });
    expect(e.body).toMatchObject({ dpi: 800, sensitivity: 1.5, edpi: 1200, attribution: ATTRIBUTION, url: "http://localhost:3000/edpi-calculator" });
    const c = await call(cm360GET, "/api/v1/cm360?dpi=800&sens=1.5", { key: KEY });
    expect(c.status).toBe(200);
    expect(c.body?.cmPer360).toBeCloseTo((360 / (800 * 0.022 * 1.5)) * 2.54, 3);
    expect(c.body).toMatchObject({ yaw: 0.022, attribution: ATTRIBUTION, url: "http://localhost:3000/cm-360-calculator" });
    for (const [h, path] of [[edpiGET, "/api/v1/edpi"], [cm360GET, "/api/v1/cm360"]] as const) {
      for (const qs of ["", "dpi=800", "dpi=-5&sens=1", "dpi=800&sens=0", "dpi=800&sens=1e2", "dpi=800&sens=%20"]) {
        const r = await call(h, `${path}?${qs}`, { key: KEY });
        expect(r.status, `${path}?${qs}`).toBe(400);
        expect(Object.keys(r.body ?? {})).toEqual(["error"]);
        expect(Object.keys(r.body?.error).sort()).toEqual(["code", "message"]);
      }
    }
  });

  it("GET /commands and /commands/{name}", async () => {
    const list = await call(commandsGET, "/api/v1/commands?q=crosshair&limit=3", { key: KEY });
    expect(list.status).toBe(200);
    expect(list.body?.commands).toHaveLength(3);
    expect(list.body).toMatchObject({ query: "crosshair", limit: 3, count: 3, attribution: ATTRIBUTION, url: "http://localhost:3000/commands" });
    expect(list.body?.total).toBeGreaterThan(3);
    const name = list.body?.commands[0].name as string;
    const one = await call(commandGET, `/api/v1/commands/${encodeURIComponent(name)}`, { key: KEY, params: { name } });
    const entry = COMMANDS.find((c) => c.name === name)!;
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ name, slug: entry.slug, syntax: entry.syntax, summary: entry.summary, requiresCheats: entry.requiresCheats, attribution: ATTRIBUTION, url: `http://localhost:3000/commands/${entry.slug}` });
    const nf = await call(commandGET, "/api/v1/commands/nope_nope", { key: KEY, params: { name: "nope_nope" } });
    expect([nf.status, nf.body?.error.code]).toEqual([404, "not_found"]);
    for (const qs of ["limit=0", "limit=500", "limit=x", "category=nope"]) expect((await call(commandsGET, `/api/v1/commands?${qs}`, { key: KEY })).status, qs).toBe(400);
  });

  it("records usage on the key without ever storing the key", async () => {
    const row = await db.apiKey.findUniqueOrThrow({ where: { id: KEY_ID } });
    expect(row.requestsTotal).toBeGreaterThan(20);
    expect(row.requestsToday).toBe(row.requestsTotal);
    expect(row.requestsDay).toBe(new Date().toISOString().slice(0, 10));
    expect(row.lastUsedAt).toBeInstanceOf(Date);
    const admin = await adminListApiKeys({ status: "active" });
    const mine = admin.rows.find((k) => k.id === KEY_ID);
    expect(mine).toMatchObject({ name: "Discord bot", prefix: KEY.slice(0, 13), requestsTotal: row.requestsTotal, owner: { id: A.id, steamId: SID.a } });
    expect(JSON.stringify(admin)).not.toContain(KEY.slice(13));
    expect(JSON.stringify(admin)).not.toContain(row.keyHash);
    expect(admin.requestsToday).toBeGreaterThanOrEqual(row.requestsToday);
    expect((await adminListApiKeys({ status: "revoked" })).rows.every((k) => k.revokedAt)).toBe(true);
  });
});

describe("API v1: rate limits", () => {
  it(`allows ${API_V1_LIMIT_PER_MIN} requests a minute per key, then 429 with Retry-After and X-RateLimit headers`, async () => {
    const { key, view } = await createApiKey(LIMIT, "rate limit key");
    const first = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect(first.status).toBe(200);
    expect(first.headers.get("x-ratelimit-limit")).toBe(String(API_V1_LIMIT_PER_MIN));
    expect(first.headers.get("x-ratelimit-remaining")).toBe(String(API_V1_LIMIT_PER_MIN - 1));
    expect(Number(first.headers.get("x-ratelimit-reset"))).toBeGreaterThan(Date.now() / 1000);
    expect(first.headers.get("x-ratelimit-limit-day")).toBe(String(API_V1_LIMIT_PER_DAY));
    expect(first.headers.get("x-ratelimit-remaining-day")).toBe(String(API_V1_LIMIT_PER_DAY - 1));

    let last = first;
    for (let i = 1; i < API_V1_LIMIT_PER_MIN; i++) last = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect(last.status).toBe(200);
    expect(last.headers.get("x-ratelimit-remaining")).toBe("0");

    const over = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect(over.status).toBe(429);
    expect(over.body).toEqual({ error: { code: "rate_limited", message: expect.stringContaining(`${API_V1_LIMIT_PER_MIN} requests per minute`) } });
    const retry = Number(over.headers.get("retry-after"));
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(60);
    expect(over.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(over.headers.get("access-control-allow-origin")).toBe("*");
    // Requests refused by the minute limit are not charged to the daily quota.
    expect((await db.apiKey.findUniqueOrThrow({ where: { id: view.id } })).requestsToday).toBe(API_V1_LIMIT_PER_MIN);
    // The limit is per key: another key is unaffected.
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key: KEY })).status).toBe(200);
  }, 60_000);

  it(`enforces ${API_V1_LIMIT_PER_DAY} requests per UTC day per key and resets on a new day`, async () => {
    const { key, view } = await createApiKey(LIMIT, "daily limit key");
    const day = new Date().toISOString().slice(0, 10);
    await db.apiKey.update({ where: { id: view.id }, data: { requestsDay: day, requestsToday: API_V1_LIMIT_PER_DAY - 1, requestsTotal: API_V1_LIMIT_PER_DAY - 1 } });
    const lastAllowed = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect(lastAllowed.status).toBe(200);
    expect(lastAllowed.headers.get("x-ratelimit-remaining-day")).toBe("0");
    const over = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect([over.status, over.body?.error.code]).toEqual([429, "daily_limit"]);
    const retry = Number(over.headers.get("retry-after"));
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(86400);
    expect(over.headers.get("x-ratelimit-remaining-day")).toBe("0");
    // A counter left over from an earlier day does not carry into today.
    await db.apiKey.update({ where: { id: view.id }, data: { requestsDay: "2026-01-01", requestsToday: API_V1_LIMIT_PER_DAY + 50 } });
    const fresh = await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key });
    expect(fresh.status).toBe(200);
    expect(fresh.headers.get("x-ratelimit-remaining-day")).toBe(String(API_V1_LIMIT_PER_DAY - 1));
    expect((await listApiKeys(LIMIT.id)).find((k) => k.id === view.id)?.requestsToday).toBe(1);
  });
});

/* ─────────────────────────────── Account export and deletion ─────────────────────────────── */

describe("account export and deletion", () => {
  it("exports widgets and key metadata but never a key or its hash", async () => {
    const data = (await exportUserData(A.id)) as unknown as { widgets: { publicId: string; loads: unknown[] }[]; apiKeys: { prefix: string }[] };
    expect(data.widgets.length).toBe(await db.widget.count({ where: { userId: A.id } }));
    expect(data.widgets.find((w) => w.loads.length > 0)).toBeTruthy();
    expect(data.apiKeys.length).toBe(await db.apiKey.count({ where: { userId: A.id } }));
    const text = JSON.stringify(data);
    expect(text).toContain(KEY.slice(0, 13));
    expect(text).not.toContain(KEY.slice(13));
    expect(text).not.toContain(sha256(KEY));
    expect(text).not.toContain("keyHash");
  });

  it("deleting an account removes its widgets, load counts and API keys, and its key stops working", async () => {
    const w = await createWidget(GONE, { toolSlug: "edpi-calculator", name: "going away" });
    await recordWidgetLoad(w, { referer: "https://gone.example/", ip: ip(77) });
    const { key } = await createApiKey(GONE, "going away key");
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key })).status).toBe(200);
    await deleteAccount(GONE.id);
    expect(await db.widget.count({ where: { userId: GONE.id } })).toBe(0);
    expect(await db.widgetLoad.count({ where: { widgetId: w.id } })).toBe(0);
    expect(await db.apiKey.count({ where: { userId: GONE.id } })).toBe(0);
    expect(await resolveWidget(w.publicId, "edpi-calculator")).toEqual({ state: "inactive", reason: "unknown" });
    expect((await call(edpiGET, "/api/v1/edpi?dpi=800&sens=1.5", { key })).status).toBe(401);
    // Other accounts are untouched.
    expect(await db.widget.count({ where: { userId: A.id } })).toBeGreaterThan(0);
  });
});
