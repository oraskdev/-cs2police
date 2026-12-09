import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The session cookie the route handlers see is whatever `jar.token` holds for the current request.
const jar = { token: "" as string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.77" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

// Email goes through a recorder: no Resend call is ever made from tests.
const mail = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; text: string; unsub: { unsubscribeUrl: string; oneClickUrl: string } }[], status: "SENT" as "SENT" | "FAILED" | "SKIPPED" }));
vi.mock("@/lib/email", async (orig) => ({
  ...(await orig<typeof import("@/lib/email")>()),
  sendNotificationEmail: async (to: string, subject: string, text: string, unsub: { unsubscribeUrl: string; oneClickUrl: string }) => {
    if (mail.status === "SENT") mail.sent.push({ to, subject, text, unsub });
    return { status: mail.status };
  },
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { generateVAPIDKeys } from "web-push";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { exportUserData, deleteAccount } from "@/lib/account";
import { notifyUser } from "@/lib/notify/deliver";
import { pushTransport, MAX_FAILURES } from "@/lib/notify/push";
import { saveNotificationPrefs, readNotificationPrefs } from "@/lib/notify/prefs";
import { unsubscribeToken } from "@/lib/notify/unsubscribe";
import { claimDispatch, finishDispatch } from "@/lib/notify/dispatch";
import { runBriefingJob, runMatchReminderJob, runTrainingReminderJob } from "@/lib/notify/jobs";
import type { BriefingSources } from "@/lib/notify/briefing";
import * as prefsRoute from "@/app/api/notifications/prefs/route";
import * as pushRoute from "@/app/api/notifications/push/route";
import * as unsubRoute from "@/app/api/notifications/unsubscribe/route";
import * as followRoute from "@/app/api/esports/follows/route";

const SID = { a: "76561198000077001", b: "76561198000077002", c: "76561198000077003" };
const TOKEN = { a: "notify-test-session-token-alpha-01", b: "notify-test-session-token-bravo-02", c: "notify-test-session-token-charl-03" };
const ORIGIN = "http://localhost:3000";
const TEAM = { a: 9800001, b: 9800002, c: 9800003 };
const TOUR = 9800100;
const MATCH = { soon: 9800201, later: 9800202, other: 9800203 };
let A: User, B: User, C: User;
const vapid = generateVAPIDKeys();
// Job runs are limited to this file's synthetic accounts so other rows in the test database cannot change the counts.
const MINE = () => [A.id, B.id, C.id];

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: Object.values(SID) } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await db.rateLimit.deleteMany({ where: { OR: ids.flatMap((id) => [{ key: `follow:${id}` }, { key: `push-sub:${id}` }]) } });
    await db.user.deleteMany({ where: { id: { in: ids } } }); // everything user-owned cascades
  }
  await db.esportsMatch.deleteMany({ where: { id: { gte: 9800000, lt: 9900000 } } });
  await db.esportsTeam.deleteMany({ where: { id: { gte: 9800000, lt: 9900000 } } });
  await db.esportsTournament.deleteMany({ where: { id: { gte: 9800000, lt: 9900000 } } });
}

beforeAll(async () => {
  await cleanup();
  const mk = (steamId: string, name: string, email: string | null) => db.user.create({ data: { steamId, personaName: `notify-test-${name}`, email, emailVerifiedAt: email ? new Date() : null } });
  A = await mk(SID.a, "alpha", "alpha@example.com");
  B = await mk(SID.b, "bravo", null); // no verified email
  C = await mk(SID.c, "charlie", "charlie@example.com");
  const exp = new Date(Date.now() + 86400_000);
  for (const [u, t] of [[A, TOKEN.a], [B, TOKEN.b], [C, TOKEN.c]] as const) await db.session.create({ data: { tokenHash: sha256(t), userId: u.id, expiresAt: exp } });
  const now = new Date();
  for (const [id, name] of [[TEAM.a, "Fixture Alpha"], [TEAM.b, "Fixture Bravo"], [TEAM.c, "Fixture Charlie"]] as const) {
    await db.esportsTeam.create({ data: { id, slug: `notify-fixture-${id}`, name, fetchedAt: now } });
  }
  await db.esportsTournament.create({ data: { id: TOUR, slug: "notify-fixture-cup", name: "Notify Fixture Cup", fetchedAt: now } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => {
  jar.token = ""; mail.sent.length = 0; mail.status = "SENT";
  process.env.VAPID_PUBLIC_KEY = vapid.publicKey; process.env.VAPID_PRIVATE_KEY = vapid.privateKey; process.env.VAPID_SUBJECT = "mailto:ops@example.com";
});
afterEach(() => { vi.restoreAllMocks(); });

const ctx = { params: Promise.resolve({}) };
function req(path: string, method: string, payload?: unknown, origin: string | null = ORIGIN) {
  const h: Record<string, string> = { "content-type": "application/json", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" };
  if (origin) h.origin = origin;
  return new NextRequest(`${ORIGIN}${path}`, { method, headers: h, body: payload === undefined ? undefined : JSON.stringify(payload) });
}
type Handler = (r: NextRequest, c: typeof ctx) => Promise<Response>;
async function call(as: keyof typeof TOKEN | null, h: Handler, path: string, method: string, payload?: unknown, origin?: string | null) {
  jar.token = as ? TOKEN[as] : "";
  const r = await h(req(path, method, payload, origin === undefined ? ORIGIN : origin), ctx);
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}
const FORM = (over: Record<string, unknown> = {}) => ({
  timezone: "UTC", channels: { inApp: true, email: true, push: false },
  topics: { daily_briefing: { inApp: true, email: true, push: false }, training_reminder: { inApp: true, email: true, push: false }, match_reminder: { inApp: true, email: false, push: false } },
  briefingHour: 8, briefingSubjects: ["updates", "fixtures", "results", "training", "tools", "favorites"], trainingTime: "18:00", matchLeadMinutes: 30, ...over,
});
const sub = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/notify-test-${n}`, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } });

describe("notification preferences API", () => {
  it("requires sign-in and a same-origin request", async () => {
    expect((await call(null, prefsRoute.GET, "/api/notifications/prefs", "GET")).status).toBe(401);
    expect((await call(null, prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM())).status).toBe(401);
    const x = await call("a", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM(), "https://evil.example");
    expect(x.status).toBe(403);
    expect(await db.notificationSetting.count({ where: { userId: A.id } })).toBe(0);
  });

  it("starts with everything off and saves only the caller's own preferences", async () => {
    const r0 = await call("a", prefsRoute.GET, "/api/notifications/prefs", "GET");
    const p0 = r0.body.prefs as Awaited<ReturnType<typeof readNotificationPrefs>>;
    expect(p0.channels).toEqual({ inApp: true, email: false, push: false });
    expect(p0.topics.daily_briefing).toEqual({ inApp: false, email: false, push: false });
    expect(p0.topics.price_alert.inApp).toBe(true);
    expect(p0.pushAvailable).toBe(true);
    const r = await call("a", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM({ timezone: "Europe/Berlin" }));
    expect(r.status).toBe(200);
    const p = r.body.prefs as typeof p0;
    expect(p.timezone).toBe("Europe/Berlin");
    expect(p.channels.email).toBe(true);
    expect(p.topics.daily_briefing.email).toBe(true);
    // B's settings are untouched.
    expect(await db.notificationSetting.count({ where: { userId: B.id } })).toBe(0);
  });

  it("rejects invalid input", async () => {
    expect((await call("a", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM({ timezone: "Mars/Base" }))).status).toBe(400);
    expect((await call("a", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM({ topics: { spam: { inApp: true, email: true, push: true } } }))).status).toBe(400);
    expect((await call("a", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM({ userId: B.id }))).status).toBe(400);
  });

  it("never switches email on without a verified address, nor push when it is not configured", async () => {
    const r = await call("b", prefsRoute.PUT, "/api/notifications/prefs", "PUT", FORM({ channels: { inApp: true, email: true, push: true }, topics: { daily_briefing: { inApp: true, email: true, push: true } } }));
    expect(r.status).toBe(200);
    const s = await db.notificationSetting.findUniqueOrThrow({ where: { userId: B.id } });
    expect(s.emailEnabled).toBe(false);
    expect(s.pushEnabled).toBe(true); // configured in this test
    expect((await db.notificationTopicPref.findUniqueOrThrow({ where: { userId_topic: { userId: B.id, topic: "daily_briefing" } } })).email).toBe(false);
    delete process.env.VAPID_PRIVATE_KEY;
    const p = await saveNotificationPrefs(B.id, FORM({ channels: { inApp: true, email: false, push: true } }) as never);
    expect(p.channels.push).toBe(false);
    expect(p.pushAvailable).toBe(false);
    expect((await call("b", pushRoute.GET, "/api/notifications/push", "GET")).body).toEqual({ available: false, publicKey: null });
  });
});

describe("notifyUser fan-out", () => {
  it("delivers only on channels the user enabled for that topic", async () => {
    await saveNotificationPrefs(A.id, FORM() as never);
    const r = await notifyUser(A.id, "daily_briefing", { subject: "Hello", body: "Body", url: "/briefing" });
    expect(r).toMatchObject({ delivered: true, inApp: "SENT", email: "SENT", push: "OFF" });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0].to).toBe("alpha@example.com");
    expect(mail.sent[0].unsub.oneClickUrl).toContain("/api/notifications/unsubscribe?t=");
    expect(await db.notification.count({ where: { userId: A.id, type: "daily_briefing" } })).toBe(1);
    // Topic not enabled: nothing at all.
    const none = await notifyUser(A.id, "team_event", { subject: "x", body: "y" });
    expect(none.delivered).toBe(false);
    expect(mail.sent).toHaveLength(1);
    // price_alert: in-app by default, for another feature to use.
    const pa = await notifyUser(C.id, "price_alert", { subject: "AK-47 | Redline below $10", body: "Your alert triggered." });
    expect(pa).toMatchObject({ inApp: "SENT", email: "OFF" });
  });

  it("does nothing for suspended or deleted accounts", async () => {
    await db.user.update({ where: { id: C.id }, data: { state: "SUSPENDED" } });
    try { expect((await notifyUser(C.id, "price_alert", { subject: "x", body: "y" })).delivered).toBe(false); }
    finally { await db.user.update({ where: { id: C.id }, data: { state: "ACTIVE" } }); }
    await expect(notifyUser(A.id, "nope" as never, { subject: "x", body: "y" })).rejects.toThrow();
  });
});

describe("one-click unsubscribe", () => {
  it("rejects a missing or forged token", async () => {
    expect((await call(null, unsubRoute.POST, "/api/notifications/unsubscribe", "POST", undefined, null)).status).toBe(400);
    const forged = unsubscribeToken(A.id, "daily_briefing").replace(/.$/, (c) => (c === "0" ? "1" : "0"));
    expect((await call(null, unsubRoute.POST, `/api/notifications/unsubscribe?t=${forged}`, "POST", undefined, null)).status).toBe(400);
  });

  it("works without a session or Origin header (RFC 8058 POST from the mail provider) and only for that user and topic", async () => {
    await saveNotificationPrefs(A.id, FORM() as never);
    await saveNotificationPrefs(C.id, FORM() as never);
    const t = unsubscribeToken(A.id, "daily_briefing");
    const r = await call(null, unsubRoute.POST, `/api/notifications/unsubscribe?t=${encodeURIComponent(t)}`, "POST", undefined, null);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, scope: "daily_briefing", subscribed: false });
    const topic = (uid: string, t2: string) => db.notificationTopicPref.findUniqueOrThrow({ where: { userId_topic: { userId: uid, topic: t2 } } });
    expect((await topic(A.id, "daily_briefing")).email).toBe(false);
    expect((await topic(A.id, "daily_briefing")).inApp).toBe(true); // only email is switched off
    expect((await topic(A.id, "training_reminder")).email).toBe(true);
    expect((await topic(C.id, "daily_briefing")).email).toBe(true);
    // Idempotent, and undoable from our own page.
    expect((await call(null, unsubRoute.POST, `/api/notifications/unsubscribe?t=${encodeURIComponent(t)}`, "POST", undefined, null)).status).toBe(200);
    expect((await call(null, unsubRoute.POST, `/api/notifications/unsubscribe?t=${encodeURIComponent(t)}&resubscribe=1`, "POST")).body.subscribed).toBe(true);
    expect((await topic(A.id, "daily_briefing")).email).toBe(true);
  });

  it("the 'email' scope turns off all email, including the older account-level preference", async () => {
    await db.user.update({ where: { id: A.id }, data: { notifyPrefs: { email: true, banChanges: true, productNotices: false } } });
    const t = unsubscribeToken(A.id, "email");
    expect((await call(null, unsubRoute.POST, `/api/notifications/unsubscribe?t=${encodeURIComponent(t)}`, "POST", undefined, null)).status).toBe(200);
    expect((await db.notificationSetting.findUniqueOrThrow({ where: { userId: A.id } })).emailEnabled).toBe(false);
    expect(((await db.user.findUniqueOrThrow({ where: { id: A.id } })).notifyPrefs as { email: boolean }).email).toBe(false);
    const r = await notifyUser(A.id, "training_reminder", { subject: "x", body: "y" });
    expect(r.email).toBe("OFF");
    expect(mail.sent).toHaveLength(0);
  });
});

describe("web push subscription lifecycle", () => {
  it("requires sign-in; validates; stores, sends, prunes 404/410 and removes on request", async () => {
    expect((await call(null, pushRoute.POST, "/api/notifications/push", "POST", sub(1))).status).toBe(401);
    expect((await call("c", pushRoute.POST, "/api/notifications/push", "POST", { ...sub(1), endpoint: "http://insecure.example/x" })).status).toBe(400);
    expect((await call("c", pushRoute.POST, "/api/notifications/push", "POST", sub(1))).status).toBe(201);
    expect((await call("c", pushRoute.POST, "/api/notifications/push", "POST", sub(2))).status).toBe(201);
    expect((await call("c", pushRoute.POST, "/api/notifications/push", "POST", sub(3))).status).toBe(201);
    expect(await db.pushSubscription.count({ where: { userId: C.id } })).toBe(3);
    const pub = await call(null, pushRoute.GET, "/api/notifications/push", "GET");
    expect(pub.body).toEqual({ available: true, publicKey: vapid.publicKey });

    await saveNotificationPrefs(C.id, FORM({ channels: { inApp: false, email: false, push: true }, topics: { match_reminder: { inApp: false, email: false, push: true } } }) as never);
    const seen: { endpoint: string; headers: Record<string, unknown>; body: Buffer | null }[] = [];
    vi.spyOn(pushTransport, "send").mockImplementation(async (d) => {
      seen.push(d);
      return d.endpoint.endsWith("-1") ? 201 : d.endpoint.endsWith("-2") ? 410 : 500;
    });
    const r = await notifyUser(C.id, "match_reminder", { subject: "Match soon", body: "Alpha vs Bravo", url: "/esports" });
    expect(r.push).toEqual({ sent: 1, removed: 1, failed: 1 });
    expect(r.delivered).toBe(true);
    expect(r.inApp).toBe("OFF");
    // Real VAPID + aes128gcm request produced by web-push.
    expect(String(seen[0].headers.Authorization)).toMatch(/^vapid t=.+, k=/);
    expect(seen[0].headers["Content-Encoding"]).toBe("aes128gcm");
    expect(seen[0].body?.length).toBeGreaterThan(100);
    const left = await db.pushSubscription.findMany({ where: { userId: C.id }, orderBy: { endpoint: "asc" } });
    expect(left.map((s) => s.endpoint.slice(-1))).toEqual(["1", "3"]); // 410 removed at once
    expect(left[0].lastSuccessAt).not.toBeNull();
    expect(left[1].failures).toBe(1);
    // A subscription that keeps failing is dropped after MAX_FAILURES.
    for (let i = 1; i < MAX_FAILURES; i++) await notifyUser(C.id, "match_reminder", { subject: "x", body: "y" });
    expect((await db.pushSubscription.findMany({ where: { userId: C.id } })).map((s) => s.endpoint.slice(-1))).toEqual(["1"]);

    // Another user cannot remove C's subscription; C can.
    expect((await call("a", pushRoute.DELETE, "/api/notifications/push", "DELETE", { endpoint: sub(1).endpoint })).body.removed).toBe(0);
    expect((await call("c", pushRoute.DELETE, "/api/notifications/push", "DELETE", { endpoint: sub(1).endpoint })).body.removed).toBe(1);
    expect(await db.pushSubscription.count({ where: { userId: C.id } })).toBe(0);
  });

  it("refuses subscriptions when push is not configured", async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    expect((await call("c", pushRoute.POST, "/api/notifications/push", "POST", sub(9))).status).toBe(503);
  });
});

describe("dispatch ledger", () => {
  it("lets exactly one concurrent claimer win, and allows bounded retries after a failure", async () => {
    const key = `test:${A.id}:${Date.now()}`;
    const wins = await Promise.all(Array.from({ length: 6 }, () => claimDispatch(key, A.id, "daily_briefing")));
    expect(wins.filter(Boolean)).toHaveLength(1);
    await finishDispatch(key, "FAILED", "x");
    expect(await claimDispatch(key, A.id, "daily_briefing")).toBe(true); // attempt 2
    await finishDispatch(key, "FAILED", "x");
    expect(await claimDispatch(key, A.id, "daily_briefing")).toBe(true); // attempt 3
    await finishDispatch(key, "FAILED", "x");
    expect(await claimDispatch(key, A.id, "daily_briefing")).toBe(false); // gives up
    await finishDispatch(key, "SENT");
    expect(await claimDispatch(key, A.id, "daily_briefing")).toBe(false);
  });
});

describe("daily briefing job", () => {
  const src = (now: Date): BriefingSources => ({ now, posts: [{ title: "Counter-Strike 2 Update", url: "https://store.steampowered.com/news/app/730/view/1", publishedAt: now }], upcoming: [], results: [], tools: [] });
  beforeEach(async () => {
    await db.notificationDispatch.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notificationTopicPref.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notificationSetting.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notification.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
  });

  it("sends once per user per local day at the chosen hour, never twice", async () => {
    await saveNotificationPrefs(A.id, FORM({ timezone: "Europe/Berlin", briefingHour: 8 }) as never);
    await saveNotificationPrefs(C.id, FORM({ timezone: "America/New_York", briefingHour: 8 }) as never);
    const t1 = new Date("2026-12-09T07:05:00Z"); // 08:05 Berlin, 02:05 New York
    const r1 = await runBriefingJob(t1, { sources: src(t1), userIds: MINE() });
    expect(r1).toMatchObject({ due: 1, sent: 1 });
    expect(mail.sent.map((m) => m.to)).toEqual(["alpha@example.com"]);
    expect(mail.sent[0].text).toContain("https://store.steampowered.com/news/app/730/view/1");
    // Repeated and overlapping runs in the same local day send nothing more.
    const again = await Promise.all([runBriefingJob(new Date("2026-12-09T07:20:00Z"), { sources: src(t1), userIds: MINE() }), runBriefingJob(new Date("2026-12-09T08:50:00Z"), { sources: src(t1), userIds: MINE() })]);
    expect(again.reduce((n, r) => n + r.sent, 0)).toBe(0);
    expect(mail.sent).toHaveLength(1);
    // New York's 08:00 comes later the same UTC day.
    const t2 = new Date("2026-12-09T13:10:00Z");
    expect((await runBriefingJob(t2, { sources: src(t2), userIds: MINE() })).sent).toBe(1);
    expect(mail.sent.map((m) => m.to)).toEqual(["alpha@example.com", "charlie@example.com"]);
    // The next local day sends again.
    const t3 = new Date("2026-12-10T07:05:00Z");
    expect((await runBriefingJob(t3, { sources: src(t3), userIds: MINE() })).sent).toBe(1);
    expect(await db.notificationDispatch.count({ where: { userId: A.id, topic: "daily_briefing" } })).toBe(2);
  });

  it("skips (and records) a day with nothing new, and does not send outside the window", async () => {
    await saveNotificationPrefs(A.id, FORM({ briefingHour: 9 }) as never);
    const now = new Date("2026-12-09T09:30:00Z");
    expect(await runBriefingJob(new Date("2026-12-09T08:59:00Z"), { sources: src(now), userIds: MINE() })).toMatchObject({ due: 0, sent: 0 });
    expect(await runBriefingJob(new Date("2026-12-09T12:30:00Z"), { sources: src(now), userIds: MINE() })).toMatchObject({ due: 0, sent: 0 });
    const r = await runBriefingJob(now, { sources: { ...src(now), posts: [] }, userIds: MINE() });
    expect(r).toMatchObject({ sent: 0, skipped: 1 });
    expect(mail.sent).toHaveLength(0);
    expect((await db.notificationDispatch.findFirstOrThrow({ where: { userId: A.id } })).status).toBe("SKIPPED");
  });

  it("a failed email is retried by a later run, at most three attempts in total", async () => {
    await saveNotificationPrefs(A.id, FORM({ channels: { inApp: false, email: true, push: false } }) as never);
    const now = new Date("2026-12-09T08:10:00Z");
    mail.status = "FAILED";
    expect((await runBriefingJob(now, { sources: src(now), userIds: MINE() })).failed).toBe(1);
    expect((await runBriefingJob(now, { sources: src(now), userIds: MINE() })).failed).toBe(1);
    mail.status = "SENT";
    expect((await runBriefingJob(now, { sources: src(now), userIds: MINE() })).sent).toBe(1);
    expect((await runBriefingJob(now, { sources: src(now), userIds: MINE() })).sent).toBe(0);
    expect(mail.sent).toHaveLength(1);
  });

  it("builds from the stored sources when none are passed", async () => {
    const now = new Date();
    await saveNotificationPrefs(A.id, FORM({ briefingHour: now.getUTCHours(), timezone: "UTC", briefingSubjects: ["favorites"] }) as never);
    await db.esportsFollow.create({ data: { userId: A.id, kind: "team", refId: TEAM.a } });
    await db.esportsMatch.create({ data: { id: MATCH.other, name: "Fixture Alpha vs Fixture Bravo", status: "not_started", scheduledAt: new Date(now.getTime() + 5 * 3600_000), opponents: [{ id: TEAM.a, name: "Fixture Alpha", acronym: null, slug: null, imageUrl: null }, { id: TEAM.b, name: "Fixture Bravo", acronym: null, slug: null, imageUrl: null }], teamIds: [TEAM.a, TEAM.b], fetchedAt: now } });
    try {
      const r = await runBriefingJob(now, { userIds: MINE() });
      expect(r.sent).toBe(1);
      expect(mail.sent[0].text).toContain("Fixture Alpha vs Fixture Bravo");
      expect(mail.sent[0].text).toContain("TEAMS AND TOURNAMENTS YOU FOLLOW");
    } finally {
      await db.esportsMatch.delete({ where: { id: MATCH.other } });
      await db.esportsFollow.deleteMany({ where: { userId: A.id } });
    }
  });
});

describe("training reminder job", () => {
  beforeEach(async () => {
    await db.notificationDispatch.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notificationTopicPref.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.trainingResult.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
  });

  it("reminds at the user's local time, only if not trained today (local day), at most once a day, streak-aware", async () => {
    await saveNotificationPrefs(A.id, FORM({ timezone: "Asia/Tokyo", trainingTime: "20:00" }) as never);
    await saveNotificationPrefs(C.id, FORM({ timezone: "Europe/Berlin", trainingTime: "20:00" }) as never);
    // Charlie trained at 00:30 Berlin time on 10 Dec (= 23:30 UTC on 9 Dec): that is "today" in Berlin.
    await db.trainingResult.create({ data: { userId: C.id, kind: "reaction", score: 250, durationMs: 30_000, createdAt: new Date("2026-12-09T23:30:00Z") } });
    // Alpha trained on 7 and 8 Dec (UTC): a 2-day streak still alive.
    for (const d of ["2026-12-07T10:00:00Z", "2026-12-08T10:00:00Z"]) await db.trainingResult.create({ data: { userId: A.id, kind: "aim", score: 50, durationMs: 30_000, createdAt: new Date(d) } });

    // 11:10 UTC = 20:10 Tokyo, 12:10 Berlin.
    const r1 = await runTrainingReminderJob(new Date("2026-12-09T11:10:00Z"), { userIds: MINE() });
    expect(r1).toMatchObject({ due: 1, sent: 1 });
    expect(mail.sent[0].subject).toBe("Keep your 2-day training streak going");
    expect((await runTrainingReminderJob(new Date("2026-12-09T11:40:00Z"), { userIds: MINE() })).sent).toBe(0); // once a day
    // 19:10 UTC on 10 Dec = 20:10 Berlin on 10 Dec: Charlie already trained that local day -> skipped.
    const r2 = await runTrainingReminderJob(new Date("2026-12-10T19:10:00Z"), { userIds: MINE() });
    expect(r2.sent).toBe(0);
    expect((await db.notificationDispatch.findFirstOrThrow({ where: { userId: C.id, topic: "training_reminder" } })).detail).toBe("already trained today");
    expect(mail.sent).toHaveLength(1);
  });
});

describe("esports follows and match reminders", () => {
  it("follow API: sign-in, CSRF, only stored teams, per-user", async () => {
    expect((await call(null, followRoute.GET, "/api/esports/follows", "GET")).body).toEqual({ signedIn: false, teams: [], tournaments: [] });
    expect((await call(null, followRoute.POST, "/api/esports/follows", "POST", { kind: "team", id: TEAM.a, follow: true })).status).toBe(401);
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "team", id: TEAM.a, follow: true }, "https://evil.example")).status).toBe(403);
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "team", id: 9899999, follow: true })).status).toBe(404);
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "player", id: TEAM.a, follow: true })).status).toBe(400);
    const r = await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "team", id: TEAM.a, follow: true });
    expect(r.body).toMatchObject({ following: true, teams: [TEAM.a] });
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "team", id: TEAM.a, follow: true })).body.teams).toEqual([TEAM.a]); // idempotent
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "tournament", id: TOUR, follow: true })).body.tournaments).toEqual([TOUR]);
    expect((await call("c", followRoute.GET, "/api/esports/follows", "GET")).body).toMatchObject({ signedIn: true, teams: [] });
    expect((await call("b", followRoute.POST, "/api/esports/follows", "POST", { kind: "tournament", id: TOUR, follow: false })).body.tournaments).toEqual([]);
  });

  it("reminds followers once per match inside their lead time, using stored data only", async () => {
    await db.notificationDispatch.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.esportsFollow.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notification.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await saveNotificationPrefs(A.id, FORM({ channels: { inApp: true, email: true, push: false }, topics: { match_reminder: { inApp: true, email: true, push: false } }, matchLeadMinutes: 30 }) as never);
    await saveNotificationPrefs(B.id, FORM({ topics: { match_reminder: { inApp: true, email: false, push: false } }, matchLeadMinutes: 120 }) as never);
    await saveNotificationPrefs(C.id, FORM({ topics: { match_reminder: { inApp: false, email: false, push: false } } }) as never); // follows but opted out
    for (const [u, team] of [[A, TEAM.a], [A, TEAM.b], [B, TEAM.a], [C, TEAM.a]] as const) await db.esportsFollow.create({ data: { userId: u.id, kind: "team", refId: team } });
    const now = new Date("2030-01-01T12:00:00Z");
    const opp = (id: number, name: string) => ({ id, name, acronym: null, slug: `notify-fixture-${id}`, imageUrl: null });
    await db.esportsMatch.create({ data: { id: MATCH.soon, name: "A vs B", status: "not_started", scheduledAt: new Date("2030-01-01T12:20:00Z"), tournamentName: "Notify Fixture Cup", opponents: [opp(TEAM.a, "Fixture Alpha"), opp(TEAM.b, "Fixture Bravo")], teamIds: [TEAM.a, TEAM.b], fetchedAt: now } });
    await db.esportsMatch.create({ data: { id: MATCH.later, name: "A vs C", status: "not_started", scheduledAt: new Date("2030-01-01T13:30:00Z"), opponents: [opp(TEAM.a, "Fixture Alpha"), opp(TEAM.c, "Fixture Charlie")], teamIds: [TEAM.a, TEAM.c], fetchedAt: now } });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const r1 = await runMatchReminderJob(now);
    // A: soon (20 min <= 30) once even though A follows both teams; B: soon and later (90 min <= 120); C: opted out.
    expect(r1.sent).toBe(3);
    expect(await db.notification.count({ where: { userId: A.id, type: "match_reminder" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: B.id, type: "match_reminder" } })).toBe(2);
    expect(await db.notification.count({ where: { userId: C.id } })).toBe(0);
    expect(mail.sent.map((m) => m.subject)).toEqual(["Fixture Alpha vs Fixture Bravo starts in about 20 minutes"]);
    expect((await db.notification.findFirstOrThrow({ where: { userId: A.id, type: "match_reminder" } })).body).toContain("/esports/teams/notify-fixture-");
    // Later runs never repeat, and A gets "later" only once it is within 30 minutes.
    expect((await runMatchReminderJob(new Date("2030-01-01T12:05:00Z"))).sent).toBe(0);
    expect((await runMatchReminderJob(new Date("2030-01-01T13:05:00Z"))).sent).toBe(1);
    expect((await runMatchReminderJob(new Date("2030-01-01T13:10:00Z"))).sent).toBe(0);
    expect(await db.notification.count({ where: { userId: A.id, type: "match_reminder" } })).toBe(2);
    // No provider call was made.
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("account export and deletion", () => {
  it("exports notification settings and follows without push secrets, and deletion removes them", async () => {
    await saveNotificationPrefs(C.id, FORM() as never);
    await db.pushSubscription.create({ data: { userId: C.id, endpoint: "https://fcm.googleapis.com/fcm/send/notify-test-export", p256dh: "p".repeat(87), auth: "a".repeat(22), userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" } });
    await db.esportsFollow.create({ data: { userId: C.id, kind: "tournament", refId: TOUR } });
    await claimDispatch(`briefing:${C.id}:2026-12-09`, C.id, "daily_briefing");
    const ex = await exportUserData(C.id);
    const json = JSON.stringify(ex);
    expect(ex.notificationSettings.settings?.timezone).toBe("UTC");
    expect(ex.notificationSettings.topics.length).toBeGreaterThan(0);
    expect(ex.notificationSettings.pushDevices).toHaveLength(1);
    expect(ex.notificationSettings.scheduledSends[0].key).toBe("briefing:2026-12-09");
    expect(ex.esportsFollows).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "tournament", pandascoreId: TOUR })]));
    expect(json).not.toContain("notify-test-export");
    expect(json).not.toContain("p".repeat(87));
    await deleteAccount(C.id);
    for (const n of await Promise.all([
      db.notificationSetting.count({ where: { userId: C.id } }), db.notificationTopicPref.count({ where: { userId: C.id } }),
      db.pushSubscription.count({ where: { userId: C.id } }), db.notificationDispatch.count({ where: { userId: C.id } }), db.esportsFollow.count({ where: { userId: C.id } }),
    ])) expect(n).toBe(0);
  });
});
