import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The session cookie the mocked request carries; switched per test.
const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.61" }),
  cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import * as results from "@/app/api/training/results/route";
import * as profile from "@/app/api/training/profile/route";
import * as board from "@/app/api/training/leaderboard/route";
import * as hide from "@/app/api/admin/training/hide/route";
import { RESULTS_PER_HOUR } from "@/lib/training/server";
import { deleteAccount, exportUserData } from "@/lib/account";

// Synthetic accounts only.
const SID = { a: "76561198000061001", b: "76561198000061002", staff: "76561198000061003", c: "76561198000061004" };
const TOK = { a: "training-test-session-token-alpha-000001", b: "training-test-session-token-bravo-000002", staff: "training-test-session-token-staff-000003", c: "training-test-session-token-charlie-0004" };
let A: User, B: User, STAFF: User, C: User;

const ORIGIN = "http://localhost:3000";
type H = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const call = (h: unknown, path: string, init: { method?: string; body?: unknown; origin?: string | null } = {}) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  return (h as H)(new NextRequest(`${ORIGIN}${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) }), { params: Promise.resolve({}) });
};
const reaction = (times = [250, 230, 270, 240, 260]) => ({ kind: "reaction", score: Math.round(times.reduce((s, t) => s + t, 0) / 5), durationMs: 20_000, detail: { times } });

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: Object.values(SID) } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await db.rateLimit.deleteMany({ where: { OR: ids.map((id) => ({ key: { endsWith: id } })) } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
}

beforeAll(async () => {
  await cleanup();
  const mk = (steamId: string, name: string, extra: Partial<User> = {}) => db.user.create({ data: { steamId, personaName: `train-test-${name}`, ...(extra as object) } });
  A = await mk(SID.a, "alpha"); B = await mk(SID.b, "bravo"); STAFF = await mk(SID.staff, "staff", { role: "SUPPORT" }); C = await mk(SID.c, "charlie");
  const future = new Date(Date.now() + 86400_000);
  for (const [u, t] of [[A, TOK.a], [B, TOK.b], [STAFF, TOK.staff], [C, TOK.c]] as const) await db.session.create({ data: { tokenHash: sha256(t), userId: u.id, expiresAt: future } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => { jar.token = undefined; });

describe("POST /api/training/results", () => {
  it("requires a signed-in session", async () => {
    const r = await call(results.POST, "/api/training/results", { method: "POST", body: reaction() });
    expect(r.status).toBe(401);
  });
  it("blocks cross-site and origin-less requests (CSRF)", async () => {
    jar.token = TOK.a;
    expect((await call(results.POST, "/api/training/results", { method: "POST", body: reaction(), origin: "https://evil.example" })).status).toBe(403);
    expect((await call(results.POST, "/api/training/results", { method: "POST", body: reaction(), origin: null })).status).toBe(403);
    expect(await db.trainingResult.count({ where: { userId: A.id } })).toBe(0);
  });
  it("saves a plausible result and unlocks the first-session achievement", async () => {
    jar.token = TOK.a;
    const r = await call(results.POST, "/api/training/results", { method: "POST", body: reaction() });
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(j.result).toMatchObject({ kind: "reaction", score: 250 });
    expect(j.newAchievements).toContain("first_session");
    const g = await (await call(results.GET, "/api/training/results")).json();
    expect(g.records).toHaveLength(1);
    expect(g.achievements.map((a: { key: string }) => a.key)).toContain("first_session");
    expect(g.profile).toEqual({ leaderboardOptIn: false, weeklyGoal: 5 });
  });
  it("rejects implausible results with 422 and stores nothing", async () => {
    jar.token = TOK.a;
    const before = await db.trainingResult.count({ where: { userId: A.id } });
    for (const bad of [reaction([79, 250, 250, 250, 250]), { ...reaction(), score: 100 }, { kind: "callouts", score: 10, durationMs: 100, detail: { map: "mirage", asked: 10, bestStreak: 10 } }, { kind: "recoil", score: 100, durationMs: 5000, detail: { pattern: "climb", difficulty: "normal", devs: Array(20).fill(0) } }]) {
      const r = await call(results.POST, "/api/training/results", { method: "POST", body: bad });
      expect(r.status, JSON.stringify(bad)).toBe(422);
    }
    expect(await db.trainingResult.count({ where: { userId: A.id } })).toBe(before);
  });
  it(`rate limits at ${RESULTS_PER_HOUR} per hour`, async () => {
    jar.token = TOK.c;
    await db.rateLimit.upsert({ where: { key: `training:${C.id}` }, create: { key: `training:${C.id}`, count: RESULTS_PER_HOUR, resetAt: new Date(Date.now() + 3600_000) }, update: { count: RESULTS_PER_HOUR, resetAt: new Date(Date.now() + 3600_000) } });
    const r = await call(results.POST, "/api/training/results", { method: "POST", body: reaction() });
    expect(r.status).toBe(429);
    expect(await db.trainingResult.count({ where: { userId: C.id } })).toBe(0);
  });
});

describe("leaderboard opt-in and moderation", () => {
  it("lists only opted-in users, by persona name", async () => {
    jar.token = TOK.b;
    expect((await call(results.POST, "/api/training/results", { method: "POST", body: reaction([200, 210, 220, 230, 240]) })).status).toBe(201);
    jar.token = undefined;
    let j = await (await call(board.GET, "/api/training/leaderboard?board=reaction")).json();
    expect(j.entries.map((e: { name: string }) => e.name)).not.toContain("train-test-bravo");
    expect(j.entries.map((e: { name: string }) => e.name)).not.toContain("train-test-alpha");

    jar.token = TOK.b;
    expect((await call(profile.POST, "/api/training/profile", { method: "POST", body: { leaderboardOptIn: true } })).status).toBe(200);
    jar.token = undefined;
    j = await (await call(board.GET, "/api/training/leaderboard?board=reaction")).json();
    const mine = j.entries.find((e: { name: string }) => e.name === "train-test-bravo");
    expect(mine).toMatchObject({ score: 220 });
    expect(j.entries.map((e: { name: string }) => e.name)).not.toContain("train-test-alpha");
    expect(JSON.stringify(j)).not.toContain(SID.b); // no Steam IDs, names only
    expect(j.canModerate).toBe(false);

    jar.token = TOK.b;
    await call(profile.POST, "/api/training/profile", { method: "POST", body: { leaderboardOptIn: false } });
    j = await (await call(board.GET, "/api/training/leaderboard?board=reaction")).json();
    expect(j.entries.map((e: { name: string }) => e.name)).not.toContain("train-test-bravo");
    await call(profile.POST, "/api/training/profile", { method: "POST", body: { leaderboardOptIn: true } });
  });
  it("rejects unknown boards and invalid profile updates", async () => {
    expect((await call(board.GET, "/api/training/leaderboard?board=reports")).status).toBe(400);
    jar.token = TOK.b;
    expect((await call(profile.POST, "/api/training/profile", { method: "POST", body: { weeklyGoal: 0 } })).status).toBe(400);
    expect((await call(profile.POST, "/api/training/profile", { method: "POST", body: { leaderboardOptIn: true }, origin: "https://evil.example" })).status).toBe(403);
  });
  it("lets staff hide an entry, audited; regular users cannot", async () => {
    const row = await db.trainingResult.findFirstOrThrow({ where: { userId: B.id } });
    jar.token = TOK.a;
    expect((await call(hide.POST, "/api/admin/training/hide", { method: "POST", body: { resultId: row.id, reason: "test hide" } })).status).toBe(403);
    jar.token = TOK.staff;
    expect((await (await call(board.GET, "/api/training/leaderboard?board=reaction")).json()).canModerate).toBe(true);
    expect((await call(hide.POST, "/api/admin/training/hide", { method: "POST", body: { resultId: row.id, reason: "implausible on review" } })).status).toBe(200);
    const log = await db.auditLog.findFirst({ where: { action: "training.result.hide", subjectId: row.id } });
    expect(log).toMatchObject({ actorId: STAFF.id, reason: "implausible on review" });
    const j = await (await call(board.GET, "/api/training/leaderboard?board=reaction")).json();
    expect(j.entries.map((e: { resultId: string }) => e.resultId)).not.toContain(row.id);
  });
});

describe("account data", () => {
  it("exports and deletes training data with the account", async () => {
    const ex = await exportUserData(A.id);
    expect(ex.training.results.length).toBe(1);
    expect(ex.training.achievements.map((a) => a.key)).toContain("first_session");
    await deleteAccount(A.id);
    expect(await db.trainingResult.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.achievement.count({ where: { userId: A.id } })).toBe(0);
  });
});
