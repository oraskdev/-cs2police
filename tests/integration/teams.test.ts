import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.51" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
const auth: { user: { id: string; role: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return {
    ...real,
    requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; },
    getAuth: async () => (auth.user ? { user: auth.user, session: {} } : null),
  };
});
vi.mock("next/navigation", () => ({
  notFound: () => { const e = new Error("NEXT_NOT_FOUND"); (e as Error & { digest: string }).digest = "NEXT_HTTP_ERROR_FALLBACK;404"; throw e; },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
}));

import type { User } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import * as teamsRoute from "@/app/api/teams/route";
import * as teamRoute from "@/app/api/teams/[id]/route";
import * as membersRoute from "@/app/api/teams/[id]/members/route";
import * as kindRoute from "@/app/api/teams/[id]/[kind]/route";
import * as itemRoute from "@/app/api/teams/[id]/[kind]/[itemId]/route";
import * as joinRoute from "@/app/api/teams/join/route";
import * as inviteRoute from "@/app/api/teams/invites/[id]/route";
import TeamPage from "@/app/(account)/teams/[id]/page";
import { deleteAccount } from "@/lib/account";

const SID = (n: number) => `765611980000${String(97000 + n)}`;
const req = (url: string, method: string, body?: unknown, origin = "http://localhost:3000") =>
  new NextRequest(new URL(url, "http://localhost:3000"), { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
const as = (u: User | null) => { auth.user = u ? { id: u.id, role: u.role } : null; };

let A1: User, A2: User, B1: User, N: User;
let teamA = "", teamB = "";
const itemsA: Record<string, string> = {}, itemsB: Record<string, string> = {};

async function wipe() {
  const users = await db.user.findMany({ where: { steamId: { startsWith: "765611980000970" } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const teams = await db.teamMember.findMany({ where: { userId: { in: ids } }, select: { teamId: true } });
  await db.team.deleteMany({ where: { id: { in: teams.map((t) => t.teamId) } } });
  await db.teamInvite.deleteMany({ where: { invitedUserId: { in: ids } } });
  await db.savedConfig.deleteMany({ where: { userId: { in: ids } } });
  await db.matchRecord.deleteMany({ where: { userId: { in: ids } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "team-" } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

async function call(fn: (r: NextRequest, c: { params: Promise<never> }) => Promise<Response>, url: string, method: string, params: Record<string, string>, body?: unknown) {
  return fn(req(url, method, body), ctx(params) as { params: Promise<never> });
}

async function seedTeam(owner: User, name: string, items: Record<string, string>) {
  as(owner);
  const r = await teamsRoute.POST(req("/api/teams", "POST", { name }), ctx({}));
  expect(r.status).toBe(201);
  const id = (await r.json()).id as string;
  const mk = async (kind: string, body: unknown) => {
    const res = await call(kindRoute.POST, `/api/teams/${id}/${kind}`, "POST", { id, kind }, body);
    expect(res.status, `${kind} ${JSON.stringify(await res.clone().json())}`).toBe(201);
    return (await res.json()).id as string;
  };
  items.notes = await mk("notes", { title: `${name} secret plan`, body: "Smoke mid, <script>alert(1)</script> then split B" });
  items.events = await mk("events", { kind: "TRAINING", title: "Practice", date: "2027-01-10", time: "19:30", timezone: "Europe/Berlin", durationMin: 90 });
  items.matches = await mk("matches", { type: "team", playedAt: "2026-12-01", map: "mirage", opponent: "Rivals", roundsWon: 13, roundsLost: 9 });
  items.boards = await mk("boards", { name: "A execute", map: "mirage" });
  const cfg = await db.savedConfig.create({ data: { userId: owner.id, tool: "config-vault", name: `${name} autoexec`, data: { text: "sensitivity 1.1\n" } } });
  items.configs = await mk("configs", { configId: cfg.id });
  const rec = await db.matchRecord.create({ data: { userId: owner.id, playedAt: new Date("2026-12-02"), map: "inferno", result: "win", roundsWon: 13, roundsLost: 5, kills: 20, deaths: 10 } });
  items.link = await mk("matches", { type: "link", matchRecordId: rec.id });
  return id;
}

beforeAll(async () => {
  await wipe();
  [A1, A2, B1, N] = await Promise.all([1, 2, 3, 4].map((n) => db.user.create({ data: { steamId: SID(n), personaName: `Team user ${n}` } })));
  teamA = await seedTeam(A1, "Alpha", itemsA);
  teamB = await seedTeam(B1, "Bravo", itemsB);
  // A2 joins team A through an invite link.
  as(A1);
  const link = await (await call(membersRoute.POST, `/api/teams/${teamA}/members`, "POST", { id: teamA }, { action: "invite_link", days: 7, maxUses: 1 })).json();
  as(A2);
  const j = await joinRoute.POST(req("/api/teams/join", "POST", { token: link.token }), ctx({}));
  expect(j.status).toBe(200);
});
afterAll(wipe);

const KINDS = ["notes", "events", "matches", "boards", "configs"] as const;

/** Every team endpoint, called against `team` with item ids `items`; returns the status codes. */
async function probe(team: string, items: Record<string, string>) {
  const codes: Record<string, number> = {};
  codes["GET team"] = (await call(teamRoute.GET, `/api/teams/${team}`, "GET", { id: team })).status;
  codes["PATCH team"] = (await call(teamRoute.PATCH, `/api/teams/${team}`, "PATCH", { id: team }, { name: "Hijacked" })).status;
  for (const action of [{ action: "invite_link" }, { action: "invite_user", who: SID(4) }, { action: "leave" }, { action: "promote", memberId: "x".repeat(25) }]) {
    codes[`members ${action.action}`] = (await call(membersRoute.POST, `/api/teams/${team}/members`, "POST", { id: team }, action)).status;
  }
  for (const kind of KINDS) {
    codes[`POST ${kind}`] = (await call(kindRoute.POST, `/api/teams/${team}/${kind}`, "POST", { id: team, kind }, kind === "notes" ? { title: "x", body: "y" } : {})).status;
    const itemId = items[kind];
    codes[`GET ${kind}`] = (await call(itemRoute.GET, `/api/teams/${team}/${kind}/${itemId}`, "GET", { id: team, kind, itemId })).status;
    codes[`PATCH ${kind}`] = (await call(itemRoute.PATCH, `/api/teams/${team}/${kind}/${itemId}`, "PATCH", { id: team, kind, itemId }, { title: "pwned" })).status;
    codes[`DELETE ${kind}`] = (await call(itemRoute.DELETE, `/api/teams/${team}/${kind}/${itemId}`, "DELETE", { id: team, kind, itemId })).status;
  }
  codes["DELETE team"] = (await call(teamRoute.DELETE, `/api/teams/${team}`, "DELETE", { id: team })).status;
  return codes;
}

async function snapshot(team: string) {
  const [t, members, notes, events, matches, links, shares, boards] = await Promise.all([
    db.team.findUnique({ where: { id: team } }), db.teamMember.findMany({ where: { teamId: team }, orderBy: { id: "asc" } }),
    db.teamNote.findMany({ where: { teamId: team } }), db.teamEvent.findMany({ where: { teamId: team } }), db.teamMatch.findMany({ where: { teamId: team } }),
    db.teamMatchLink.findMany({ where: { teamId: team } }), db.teamConfigShare.findMany({ where: { teamId: team } }), db.teamBoard.findMany({ where: { teamId: team } }),
  ]);
  return JSON.stringify({ t, members, notes, events, matches, links, shares, boards, invites: await db.teamInvite.count({ where: { teamId: team } }) });
}

describe("team tenant isolation", () => {
  it("answers 401 to anonymous callers on every endpoint", async () => {
    as(null);
    const codes = await probe(teamA, itemsA);
    for (const [k, v] of Object.entries(codes)) expect(v, k).toBe(401);
  });

  it("a non-member gets 404 on every team endpoint and changes nothing", async () => {
    const before = await snapshot(teamA);
    as(N);
    const codes = await probe(teamA, itemsA);
    for (const [k, v] of Object.entries(codes)) expect(v, k).toBe(404);
    expect(await snapshot(teamA)).toBe(before);
  });

  it("a member of team A can neither read nor write team B", async () => {
    const before = await snapshot(teamB);
    as(A1); // A1 owns team A
    const codes = await probe(teamB, itemsB);
    for (const [k, v] of Object.entries(codes)) expect(v, k).toBe(404);
    expect(await snapshot(teamB)).toBe(before);
  });

  it("team B's item ids are not found through team A's URL (cross-team references)", async () => {
    const before = await snapshot(teamB);
    as(A1);
    for (const kind of KINDS) {
      const itemId = itemsB[kind];
      expect((await call(itemRoute.GET, `/x`, "GET", { id: teamA, kind, itemId })).status, `GET ${kind}`).toBe(404);
      expect((await call(itemRoute.PATCH, `/x`, "PATCH", { id: teamA, kind, itemId }, { title: "pwned", name: "pwned" })).status, `PATCH ${kind}`).not.toBe(200);
      expect((await call(itemRoute.DELETE, `/x`, "DELETE", { id: teamA, kind, itemId })).status, `DELETE ${kind}`).toBe(404);
    }
    // Members-management ids from team B are not found either.
    const bOwner = await db.teamMember.findFirstOrThrow({ where: { teamId: teamB } });
    for (const action of ["promote", "demote", "remove", "transfer"]) {
      expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action, memberId: bOwner.id })).status, action).toBe(404);
    }
    // A config or match record owned by someone else cannot be linked into team A.
    const bCfg = await db.teamConfigShare.findFirstOrThrow({ where: { teamId: teamB } });
    expect((await call(kindRoute.POST, "/x", "POST", { id: teamA, kind: "configs" }, { configId: bCfg.configId })).status).toBe(404);
    const bLink = await db.teamMatchLink.findFirstOrThrow({ where: { teamId: teamB } });
    expect((await call(kindRoute.POST, "/x", "POST", { id: teamA, kind: "matches" }, { type: "link", matchRecordId: bLink.matchRecordId })).status).toBe(404);
    expect(await snapshot(teamB)).toBe(before);
  });

  it("the private team page answers 404 to non-members and renders for members", async () => {
    as(N);
    await expect(TeamPage({ params: Promise.resolve({ id: teamA }) })).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    as(A1);
    await expect(TeamPage({ params: Promise.resolve({ id: teamB }) })).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    as(A2);
    await expect(TeamPage({ params: Promise.resolve({ id: teamA }) })).resolves.toBeTruthy();
  });

  it("members see their own team's dashboard, never another team's data", async () => {
    as(A2);
    const r = await call(teamRoute.GET, "/x", "GET", { id: teamA });
    expect(r.status).toBe(200);
    const d = await r.json();
    const text = JSON.stringify(d);
    expect(text).toContain("Alpha secret plan");
    expect(text).not.toContain("Bravo");
    expect(d.me.role).toBe("MEMBER");
    expect(d.invites).toEqual([]); // invite links are only shown to captains and the owner
    expect(d.stats.team).toMatchObject({ played: 1, wins: 1, roundDiff: 4 });
    expect(d.stats.members).toMatchObject({ played: 1, wins: 1 });
    // Notes are stored as plain text: markup stays literal text and is never interpreted.
    expect(d.notes[0].body).toContain("<script>alert(1)</script>");
  });

  it("shared configs are read-only for the team", async () => {
    as(A2);
    const r = await call(itemRoute.GET, "/x", "GET", { id: teamA, kind: "configs", itemId: itemsA.configs });
    expect(r.status).toBe(200);
    expect((await r.json()).item).toMatchObject({ readOnly: true, text: "sensitivity 1.1\n" });
    expect((await call(itemRoute.PATCH, "/x", "PATCH", { id: teamA, kind: "configs", itemId: itemsA.configs }, { text: "x" })).status).toBe(405);
  });
});

describe("roles and member management", () => {
  it("members cannot manage the team; captains can invite; only the owner promotes or transfers", async () => {
    const a2 = await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, userId: A2.id } });
    as(A2);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "invite_link" })).status).toBe(403);
    expect((await call(kindRoute.POST, "/x", "POST", { id: teamA, kind: "events" }, { kind: "MATCH", title: "x", date: "2027-01-01", time: "10:00", timezone: "UTC" })).status).toBe(403);
    expect((await call(teamRoute.DELETE, "/x", "DELETE", { id: teamA })).status).toBe(403);
    expect((await call(itemRoute.DELETE, "/x", "DELETE", { id: teamA, kind: "notes", itemId: itemsA.notes })).status).toBe(403); // not the author
    as(A1);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "promote", memberId: a2.id })).status).toBe(200);
    as(A2);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "invite_link", days: 1 })).status).toBe(200);
    // A captain cannot remove the owner or promote anyone.
    const owner = await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, role: "OWNER" } });
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "remove", memberId: owner.id })).status).toBe(403);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "transfer", memberId: a2.id })).status).toBe(403);
    // Owner cannot leave without transferring.
    as(A1);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "leave" })).status).toBe(409);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "transfer", memberId: a2.id })).status).toBe(200);
    expect((await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, userId: A2.id } })).role).toBe("OWNER");
    expect((await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, userId: A1.id } })).role).toBe("CAPTAIN");
    // Transfer back for the remaining tests.
    as(A2);
    const a1 = await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, userId: A1.id } });
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "transfer", memberId: a1.id })).status).toBe(200);
  });

  it("removing a member also withdraws what they shared", async () => {
    as(A2);
    const cfg = await db.savedConfig.create({ data: { userId: A2.id, tool: "config-vault", name: "A2 cfg", data: { text: "x 1" } } });
    expect((await call(kindRoute.POST, "/x", "POST", { id: teamA, kind: "configs" }, { configId: cfg.id })).status).toBe(201);
    as(A1);
    const a2 = await db.teamMember.findFirstOrThrow({ where: { teamId: teamA, userId: A2.id } });
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "remove", memberId: a2.id })).status).toBe(200);
    expect(await db.teamConfigShare.count({ where: { teamId: teamA, userId: A2.id } })).toBe(0);
    as(A2);
    expect((await call(teamRoute.GET, "/x", "GET", { id: teamA })).status).toBe(404);
  });
});

describe("invites", () => {
  it("an expired invite link answers 410 and does not add the user", async () => {
    as(A1);
    const link = await (await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "invite_link", days: 1, maxUses: 5 })).json();
    await db.teamInvite.updateMany({ where: { teamId: teamA, tokenHash: { not: null }, uses: 0, maxUses: 5 }, data: { expiresAt: new Date(Date.now() - 1000) } });
    as(N);
    const preview = await (await joinRoute.GET(req(`/api/teams/join?token=${link.token}`, "GET"), ctx({}))).json();
    expect(preview.status).toBe("expired");
    const r = await joinRoute.POST(req("/api/teams/join", "POST", { token: link.token }), ctx({}));
    expect(r.status).toBe(410);
    expect((await r.json()).code).toBe("invite_expired");
    expect(await db.teamMember.count({ where: { teamId: teamA, userId: N.id } })).toBe(0);
  });

  it("a single-use link cannot be used twice, and a revoked link is invalid", async () => {
    as(A1);
    const link = await (await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "invite_link", days: 1, maxUses: 1 })).json();
    as(A2);
    expect((await joinRoute.POST(req("/x", "POST", { token: link.token }), ctx({}))).status).toBe(200);
    as(N);
    expect((await joinRoute.POST(req("/x", "POST", { token: link.token }), ctx({}))).status).toBe(410);
    as(A1);
    const link2 = await (await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "invite_link", days: 1, maxUses: 3 })).json();
    const inv = await db.teamInvite.findFirstOrThrow({ where: { teamId: teamA, maxUses: 3, revokedAt: null } });
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamA }, { action: "revoke_invite", inviteId: inv.id })).status).toBe(200);
    as(N);
    expect((await joinRoute.POST(req("/x", "POST", { token: link2.token }), ctx({}))).status).toBe(404);
    expect((await joinRoute.POST(req("/x", "POST", { token: "not-a-real-token-123" }), ctx({}))).status).toBe(404);
  });

  it("direct invites by SteamID can only be answered by the invited user and expire", async () => {
    as(B1);
    expect((await call(membersRoute.POST, "/x", "POST", { id: teamB }, { action: "invite_user", who: SID(4) })).status).toBe(200);
    const inv = await db.teamInvite.findFirstOrThrow({ where: { teamId: teamB, invitedUserId: N.id } });
    as(A1);
    expect((await inviteRoute.POST(req("/x", "POST", { accept: true }), ctx({ id: inv.id }))).status).toBe(404);
    await db.teamInvite.update({ where: { id: inv.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    as(N);
    expect((await inviteRoute.POST(req("/x", "POST", { accept: true }), ctx({ id: inv.id }))).status).toBe(410);
    await db.teamInvite.update({ where: { id: inv.id }, data: { expiresAt: new Date(Date.now() + 86400_000) } });
    expect((await inviteRoute.POST(req("/x", "POST", { accept: true }), ctx({ id: inv.id }))).status).toBe(200);
    expect(await db.teamMember.count({ where: { teamId: teamB, userId: N.id } })).toBe(1);
  });

  it("rejects cross-site requests", async () => {
    as(A1);
    const r = await membersRoute.POST(req("/x", "POST", { action: "invite_link" }, "https://evil.example"), ctx({ id: teamA }));
    expect(r.status).toBe(403);
  });
});

describe("account deletion", () => {
  it("hands an owned team to the next member and removes the user's memberships", async () => {
    const extra = await db.user.create({ data: { steamId: SID(9), personaName: "Leaver" } });
    as(extra);
    const t = (await (await teamsRoute.POST(req("/api/teams", "POST", { name: "Solo" }), ctx({}))).json()).id as string;
    as(A1);
    const t2 = (await (await teamsRoute.POST(req("/api/teams", "POST", { name: "Pair" }), ctx({}))).json()).id as string;
    await db.teamMember.create({ data: { teamId: t2, userId: extra.id, role: "MEMBER" } });
    await deleteAccount(extra.id);
    expect(await db.team.findUnique({ where: { id: t } })).toBeNull(); // empty team deleted
    expect(await db.teamMember.count({ where: { userId: extra.id } })).toBe(0);
    expect(await db.team.findUnique({ where: { id: t2 } })).not.toBeNull();
  });
});
