import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The session cookie the route handlers see is whatever `jar.token` holds for the current request.
const jar = { token: "" as string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.71" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { ipHash, sha256 } from "@/lib/crypto";
import { listRoadmap, LIMITS } from "@/lib/feedback";
import { RATING_MIN_COUNT } from "@/lib/feedback-shared";
import { deleteAccount, exportUserData } from "@/lib/account";
import { sitemapUrls } from "@/lib/sitemap";
import * as suggestions from "@/app/api/feedback/suggestions/route";
import * as votes from "@/app/api/feedback/votes/route";
import * as ratings from "@/app/api/feedback/ratings/route";
import * as survey from "@/app/api/feedback/survey/route";
import * as modRoute from "@/app/api/admin/feedback/[id]/route";
import * as modRatings from "@/app/api/admin/feedback/ratings/route";

// Synthetic accounts only (SteamID64s in an unused test range). Nothing here is seeded into real databases.
const N = 8;
const sid = (i: number) => `7656119800007${String(1000 + i)}`;
const token = (i: number) => `feedback-test-session-token-${String(i).padStart(4, "0")}-abcdef`;
const ORIGIN = "http://localhost:3000";
const TOOL = "cs2-sensitivity-converter";
const IP_KEY = `fb:survey:ip:${ipHash("203.0.113.71")}`;
let U: User[] = [];
let staff: User;
const STAFF_SID = "76561198000079999";
const STAFF_TOKEN = "feedback-test-session-token-staff-abcdef";

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: [...Array.from({ length: N }, (_, i) => sid(i)), STAFF_SID] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.feedbackItem.deleteMany({ where: { OR: [{ userId: { in: ids } }, { title: { startsWith: "FBT " } }] } });
  await db.surveyResponse.deleteMany({ where: { OR: [{ userId: { in: ids } }, { context: { in: ["feedback", "roadmap"] }, userId: null }] } });
  await db.rateLimit.deleteMany({ where: { OR: [...ids.map((id) => ({ key: { contains: id } })), { key: IP_KEY }] } });
  await db.toolRating.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } }); // sessions and votes cascade
}

beforeAll(async () => {
  await cleanup();
  const exp = new Date(Date.now() + 86400_000);
  U = [];
  for (let i = 0; i < N; i++) {
    const u = await db.user.create({ data: { steamId: sid(i), personaName: `fb-test-${i}` } });
    await db.session.create({ data: { tokenHash: sha256(token(i)), userId: u.id, expiresAt: exp } });
    U.push(u);
  }
  staff = await db.user.create({ data: { steamId: STAFF_SID, personaName: "fb-test-staff", role: "SUPPORT" } });
  await db.session.create({ data: { tokenHash: sha256(STAFF_TOKEN), userId: staff.id, expiresAt: exp } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => { jar.token = ""; });

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function call(as: number | "staff" | null, fn: Handler, method: string, payload?: unknown, opts: { origin?: string | null; query?: string; params?: Record<string, string> } = {}) {
  jar.token = as === null ? "" : as === "staff" ? STAFF_TOKEN : token(as);
  const h: Record<string, string> = { "content-type": "application/json" };
  const origin = opts.origin === undefined ? ORIGIN : opts.origin;
  if (origin) h.origin = origin;
  const r = await fn(new NextRequest(`${ORIGIN}/api/x${opts.query ?? ""}`, { method, headers: h, body: payload === undefined ? undefined : JSON.stringify(payload) }), { params: Promise.resolve(opts.params ?? {}) });
  return { status: r.status, j: (await r.json()) as Record<string, unknown> };
}
const suggest = (as: number | null, title: string, extra: Record<string, unknown> = {}, origin?: string | null) =>
  call(as, suggestions.POST as Handler, "POST", { title, body: "A description that is long enough to pass validation.", ...extra }, { origin });
const approve = (id: string, status = "approved") => db.feedbackItem.update({ where: { id }, data: { status } });

describe("suggestions: auth, CSRF, sanitising and moderation gating", () => {
  it("requires sign-in for posting, voting and rating", async () => {
    expect((await suggest(null, "FBT anonymous idea")).status).toBe(401);
    expect((await call(null, votes.POST as Handler, "POST", { itemId: "x", on: true })).status).toBe(401);
    expect((await call(null, ratings.POST as Handler, "POST", { tool: TOOL, stars: 5 })).status).toBe(401);
    expect((await call(null, suggestions.GET as Handler, "GET")).status).toBe(401);
  });

  it("blocks cross-site and origin-less mutations", async () => {
    const evil = await suggest(0, "FBT cross site idea", {}, "https://evil.example");
    expect(evil.status).toBe(403);
    expect(evil.j.code).toBe("csrf");
    expect((await suggest(0, "FBT no origin idea", {}, null)).status).toBe(403);
    expect((await call(0, ratings.POST as Handler, "POST", { tool: TOOL, stars: 4 }, { origin: "https://evil.example" })).status).toBe(403);
    expect(await db.feedbackItem.count({ where: { title: { in: ["FBT cross site idea", "FBT no origin idea"] } } })).toBe(0);
  });

  it("stores new suggestions as pending, strips HTML, validates lengths and tools", async () => {
    const r = await suggest(0, "FBT <b>Bold</b> idea <script>x</script>", { body: "Please <img src=x onerror=alert(1)> add this feature to the site soon." });
    expect(r.status).toBe(201);
    expect(r.j.status).toBe("pending");
    const row = await db.feedbackItem.findUniqueOrThrow({ where: { id: r.j.id as string } });
    expect(row.title).toBe("FBT Bold idea x");
    expect(row.body).not.toMatch(/[<>]/);
    expect((await suggest(0, "short")).status).toBe(400);
    expect((await suggest(0, "FBT long body", { body: "x".repeat(2100) })).status).toBe(400);
    expect((await suggest(0, "FBT bad tool idea", { toolSlug: "not-a-real-tool" })).status).toBe(400);
    expect((await suggest(0, "FBT Bold idea x")).status).toBe(409); // duplicate title from the same user
  });

  it("never shows pending suggestions publicly and refuses votes on them", async () => {
    const r = await suggest(1, "FBT pending only idea");
    const id = r.j.id as string;
    expect((await listRoadmap()).some((i) => i.id === id)).toBe(false);
    const v = await call(2, votes.POST as Handler, "POST", { itemId: id, on: true });
    expect(v.status).toBe(404);
    expect(await db.feedbackVote.count({ where: { itemId: id } })).toBe(0);
    for (const s of ["declined", "spam"]) {
      await approve(id, s);
      expect((await listRoadmap()).some((i) => i.id === id)).toBe(false);
    }
  });

  it("keeps each user's own list private to them", async () => {
    await suggest(3, "FBT user three private idea");
    const mine3 = await call(3, suggestions.GET as Handler, "GET");
    const mine4 = await call(4, suggestions.GET as Handler, "GET");
    const titles = (x: { j: Record<string, unknown> }) => (x.j.suggestions as { title: string }[]).map((s) => s.title);
    expect(titles(mine3)).toContain("FBT user three private idea");
    expect(titles(mine4)).not.toContain("FBT user three private idea");
  });
});

describe("roadmap and votes", () => {
  it("lists approved items without submitter identity and counts votes idempotently", async () => {
    const before = (await sitemapUrls("pages")).map((u) => new URL(u.loc).pathname);
    const r = await suggest(5, "FBT roadmap idea to vote on");
    const id = r.j.id as string;
    if ((await listRoadmap()).length === 0) expect(before).not.toContain("/roadmap");
    await approve(id);

    const item = (await listRoadmap()).find((i) => i.id === id);
    expect(item).toBeTruthy();
    expect(Object.keys(item!)).not.toEqual(expect.arrayContaining(["userId"]));
    expect(JSON.stringify(item)).not.toContain(U[5].id);
    expect((await sitemapUrls("pages")).map((u) => new URL(u.loc).pathname)).toContain("/roadmap");

    const v1 = await call(6, votes.POST as Handler, "POST", { itemId: id, on: true });
    const v2 = await call(6, votes.POST as Handler, "POST", { itemId: id, on: true });
    expect(v1.j.voteCount).toBe(1);
    expect(v2.j.voteCount).toBe(1);
    expect((await call(7, votes.POST as Handler, "POST", { itemId: id, on: true })).j.voteCount).toBe(2);
    expect((await call(6, votes.GET as Handler, "GET")).j.itemIds).toContain(id);
    expect((await call(6, votes.POST as Handler, "POST", { itemId: id, on: false })).j.voteCount).toBe(1);
    expect((await call(6, votes.POST as Handler, "POST", { itemId: id, on: false })).j.voteCount).toBe(1);
    expect((await db.feedbackItem.findUniqueOrThrow({ where: { id } })).voteCount).toBe(1);

    await approve(id, "shipped");
    const closed = await call(6, votes.POST as Handler, "POST", { itemId: id, on: true });
    expect(closed.status).toBe(409);
  });

  it("rate-limits vote changes per user", async () => {
    const r = await suggest(4, "FBT rate limited vote idea");
    await approve(r.j.id as string);
    await db.rateLimit.upsert({ where: { key: `fb:vote:${U[4].id}` }, create: { key: `fb:vote:${U[4].id}`, count: LIMITS.votesPerHour, resetAt: new Date(Date.now() + 3600_000) }, update: { count: LIMITS.votesPerHour, resetAt: new Date(Date.now() + 3600_000) } });
    const v = await call(4, votes.POST as Handler, "POST", { itemId: r.j.id, on: true });
    expect(v.status).toBe(429);
    await db.rateLimit.deleteMany({ where: { key: `fb:vote:${U[4].id}` } });
  });
});

describe("abuse limits on suggestions", () => {
  it("caps suggestions per day", async () => {
    await db.rateLimit.deleteMany({ where: { key: `fb:suggest:${U[2].id}` } });
    const codes: number[] = [];
    for (let i = 0; i < LIMITS.suggestPerDay + 1; i++) codes.push((await suggest(2, `FBT daily cap idea number ${i}`)).status);
    expect(codes.slice(0, LIMITS.suggestPerDay).every((c) => c === 201)).toBe(true);
    expect(codes[LIMITS.suggestPerDay]).toBe(429);
  });

  it("pauses accounts with repeated spam strikes", async () => {
    await db.feedbackItem.createMany({ data: [1, 2, 3].map((n) => ({ userId: U[7].id, title: `FBT spam strike ${n}`, body: "spam spam spam spam spam", status: "spam" })) });
    const r = await suggest(7, "FBT after spam strikes");
    expect(r.status).toBe(403);
    expect(r.j.code).toBe("feedback_blocked");
  });
});

describe("moderation (admin)", () => {
  it("is refused to ordinary users and audited for staff", async () => {
    const r = await suggest(1, "FBT moderation target idea");
    const id = r.j.id as string;
    const denied = await call(1, modRoute.POST as Handler, "POST", { status: "approved" }, { params: { id } });
    expect(denied.status).toBe(403);
    expect((await db.feedbackItem.findUniqueOrThrow({ where: { id } })).status).toBe("pending");

    const ok = await call("staff", modRoute.POST as Handler, "POST", { status: "planned", title: "FBT moderation target <i>edited</i>", reason: "fixed wording", staffNote: "check with design" }, { params: { id } });
    expect(ok.status).toBe(200);
    const row = await db.feedbackItem.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: "planned", title: "FBT moderation target edited", moderatedById: staff.id, staffNote: "check with design" });
    const log = await db.auditLog.findFirst({ where: { action: "feedback.moderate", subjectId: id }, orderBy: { createdAt: "desc" } });
    expect(log?.actorId).toBe(staff.id);
    expect(log?.reason).toBe("fixed wording");
    expect((await call("staff", modRoute.POST as Handler, "POST", { status: "approved" }, { params: { id }, origin: "https://evil.example" })).status).toBe(403);
    expect((await call("staff", modRoute.POST as Handler, "POST", { status: "bogus" }, { params: { id } })).status).toBe(400);
  });
});

describe("tool ratings", () => {
  it("hides the average below the threshold, allows one changeable rating per user", async () => {
    const anon = await call(null, ratings.GET as Handler, "GET", undefined, { query: `?tool=${TOOL}` });
    expect(anon.status).toBe(200);
    expect(anon.j.mine).toBeNull();
    expect((await call(null, ratings.GET as Handler, "GET", undefined, { query: "?tool=nope-tool" })).status).toBe(400);

    for (let i = 0; i < RATING_MIN_COUNT - 1; i++) {
      const r = await call(i, ratings.POST as Handler, "POST", { tool: TOOL, stars: 4 });
      expect(r.status).toBe(200);
      expect(r.j).toMatchObject({ enough: false, average: null, count: null, mine: 4 });
    }
    const changed = await call(0, ratings.POST as Handler, "POST", { tool: TOOL, stars: 2 });
    expect(changed.j.mine).toBe(2);
    expect(await db.toolRating.count({ where: { toolSlug: TOOL, userId: U[0].id } })).toBe(1);

    const fifth = await call(RATING_MIN_COUNT - 1, ratings.POST as Handler, "POST", { tool: TOOL, stars: 5 });
    // 2 + 4 + 4 + 4 + 5 = 19 over 5 ratings
    expect(fifth.j).toMatchObject({ enough: true, count: 5, average: 3.8, mine: 5 });

    expect((await call(0, ratings.POST as Handler, "POST", { tool: TOOL, stars: 6 })).status).toBe(400);
    expect((await call(0, ratings.POST as Handler, "POST", { tool: "not-a-real-tool", stars: 3 })).status).toBe(400);

    const removed = await call(RATING_MIN_COUNT - 1, ratings.DELETE as Handler, "DELETE", { tool: TOOL });
    expect(removed.j).toMatchObject({ enough: false, mine: null, average: null });
  });

  it("lets staff remove an abusive rating with a reason, audited", async () => {
    await call(6, ratings.POST as Handler, "POST", { tool: TOOL, stars: 1 });
    expect((await call("staff", modRatings.POST as Handler, "POST", { toolSlug: TOOL, userId: U[6].id })).status).toBe(400); // reason required
    expect((await call(6, modRatings.POST as Handler, "POST", { toolSlug: TOOL, userId: U[6].id, reason: "rating campaign" })).status).toBe(403);
    expect((await call("staff", modRatings.POST as Handler, "POST", { toolSlug: TOOL, userId: U[6].id, reason: "rating campaign" })).status).toBe(200);
    expect(await db.toolRating.count({ where: { toolSlug: TOOL, userId: U[6].id } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: "feedback.rating_remove", actorId: staff.id } })).toBeGreaterThan(0);
  });
});

describe("usefulness survey", () => {
  it("accepts optional anonymous answers, validates, and rate-limits", async () => {
    await db.rateLimit.deleteMany({ where: { key: IP_KEY } });
    expect((await call(null, survey.POST as Handler, "POST", { context: "roadmap", score: 4 })).status).toBe(201);
    expect((await call(null, survey.POST as Handler, "POST", { context: "roadmap", score: 0 })).status).toBe(400);
    expect((await call(null, survey.POST as Handler, "POST", { context: "elsewhere", score: 3 })).status).toBe(400);
    for (let i = 1; i < LIMITS.surveysPerDay; i++) await call(null, survey.POST as Handler, "POST", { context: "feedback", score: 5 });
    expect((await call(null, survey.POST as Handler, "POST", { context: "feedback", score: 5 })).status).toBe(429);
    expect((await call(null, survey.POST as Handler, "POST", { context: "feedback", score: 5 }, { origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("account export and deletion", () => {
  it("exports the user's feedback, then erases votes/ratings and unlinks public items on deletion", async () => {
    const u = U[3];
    const pub = await suggest(3, "FBT deletion public idea");
    await approve(pub.j.id as string);
    const priv = await suggest(3, "FBT deletion pending idea");
    const other = await suggest(5, "FBT deletion other users idea");
    await approve(other.j.id as string);
    await call(3, votes.POST as Handler, "POST", { itemId: other.j.id, on: true });
    await call(3, ratings.POST as Handler, "POST", { tool: TOOL, stars: 3 });
    await call(3, survey.POST as Handler, "POST", { context: "feedback", score: 3 });
    expect((await db.feedbackItem.findUniqueOrThrow({ where: { id: other.j.id as string } })).voteCount).toBe(1);

    const exp = await exportUserData(u.id);
    expect(exp.feedback.suggestions.map((s) => s.title)).toEqual(expect.arrayContaining(["FBT deletion public idea", "FBT deletion pending idea"]));
    expect(exp.feedback.votes.map((v) => v.suggestion)).toContain("FBT deletion other users idea");
    expect(exp.feedback.toolRatings).toContainEqual(expect.objectContaining({ tool: TOOL, stars: 3 }));
    expect(exp.feedback.surveyAnswers.length).toBeGreaterThan(0);

    await deleteAccount(u.id);
    expect(await db.feedbackItem.findUnique({ where: { id: priv.j.id as string } })).toBeNull();
    const kept = await db.feedbackItem.findUniqueOrThrow({ where: { id: pub.j.id as string } });
    expect(kept.userId).toBeNull();
    expect(await db.feedbackVote.count({ where: { userId: u.id } })).toBe(0);
    expect((await db.feedbackItem.findUniqueOrThrow({ where: { id: other.j.id as string } })).voteCount).toBe(0);
    expect(await db.toolRating.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.surveyResponse.count({ where: { userId: u.id } })).toBe(0);
  });
});
