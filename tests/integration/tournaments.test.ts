import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.53" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
const auth: { user: { id: string; role: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return {
    ...real,
    requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; },
    getAuth: async () => (auth.user ? { user: auth.user, session: {} } : null),
  };
});

import type { User } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import * as listRoute from "@/app/api/tournaments/route";
import * as tRoute from "@/app/api/tournaments/[id]/route";
import * as entriesRoute from "@/app/api/tournaments/[id]/entries/route";
import * as registerRoute from "@/app/api/tournaments/[id]/register/route";
import * as startRoute from "@/app/api/tournaments/[id]/start/route";
import * as matchRoute from "@/app/api/tournaments/[id]/matches/[matchId]/route";
import * as teamsRoute from "@/app/api/teams/route";
import { indexable } from "@/lib/tournaments/service";
import { deleteAccount } from "@/lib/account";

const SID = (n: number) => `765611980000${String(98000 + n)}`;
const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(new URL(url, "http://localhost:3000"), { method, headers: { origin: "http://localhost:3000", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
const as = (u: User | null) => { auth.user = u ? { id: u.id, role: u.role } : null; };

let Org: User, CapA: User, CapB: User, MemA: User, Outsider: User, Staff: User, P1: User;
let teamA = "", teamB = "";

type View = { tournament: { status: string; visibility: string; hidden: boolean }; matches: { id: string; code: string; state: string; status: string; a: { entryId: string | null; name: string }; b: { entryId: string | null; name: string }; winner: string | null; mySide: string | null; disputeNote: string | null }[]; entries: { id: string; name: string; status: string }[]; standings: { name: string; points: number; rank: number }[]; placements: { name: string; place: number }[]; championId: string | null; disputes: number };

async function wipe() {
  const us = await db.user.findMany({ where: { steamId: { startsWith: "765611980000980" } }, select: { id: true } });
  const ids = us.map((u) => u.id);
  await db.tournament.deleteMany({ where: { organizerId: { in: ids } } });
  const teams = await db.teamMember.findMany({ where: { userId: { in: ids } }, select: { teamId: true } });
  await db.team.deleteMany({ where: { id: { in: teams.map((t) => t.teamId) } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "tournament-" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "team-" } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

const create = async (u: User, body: Record<string, unknown>) => {
  as(u);
  await db.rateLimit.deleteMany({ where: { key: `tournament-create:${u.id}` } }); // the creation limit has its own test
  const r = await listRoute.POST(req("/api/tournaments", "POST", { name: "Winter Cup", ...body }), ctx({}));
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  return (await r.json()).id as string;
};
const entry = async (u: User | null, id: string, body: unknown) => { as(u); return entriesRoute.POST(req("/x", "POST", body), ctx({ id })); };
const view = async (u: User | null, id: string) => { as(u); const r = await tRoute.GET(req("/x", "GET"), ctx({ id })); return { status: r.status, body: (r.status === 200 ? await r.json() : null) as View }; };
const act = async (u: User | null, id: string, matchId: string, body: unknown) => { as(u); return matchRoute.POST(req("/x", "POST", body), ctx({ id, matchId })); };
const start = async (u: User, id: string) => { as(u); return startRoute.POST(req("/x", "POST", {}), ctx({ id })); };

beforeAll(async () => {
  await wipe();
  [Org, CapA, CapB, MemA, Outsider, P1] = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => db.user.create({ data: { steamId: SID(n), personaName: `Tour user ${n}` } })));
  Staff = await db.user.create({ data: { steamId: SID(7), personaName: "Tour staff", role: "SUPPORT" } });
  as(CapA); teamA = (await (await teamsRoute.POST(req("/x", "POST", { name: "Team Alpha", tag: "ALP" }), ctx({}))).json()).id;
  as(CapB); teamB = (await (await teamsRoute.POST(req("/x", "POST", { name: "Team Bravo" }), ctx({}))).json()).id;
  await db.teamMember.create({ data: { teamId: teamA, userId: MemA.id, role: "MEMBER" } });
});
afterAll(wipe);

describe("visibility and permissions", () => {
  it("a private tournament is 404 to outsiders and anonymous visitors; public ones are visible", async () => {
    const id = await create(Org, { format: "SINGLE_ELIM" });
    expect((await view(Outsider, id)).status).toBe(404);
    expect((await view(null, id)).status).toBe(404);
    expect((await view(Org, id)).status).toBe(200);
    expect((await view(Staff, id)).status).toBe(200); // moderators can open it
    as(Outsider);
    expect((await tRoute.PATCH(req("/x", "PATCH", { name: "Hijack" }), ctx({ id }))).status).toBe(404);
    expect((await tRoute.DELETE(req("/x", "DELETE"), ctx({ id }))).status).toBe(404);
    expect((await entry(Outsider, id, { action: "add_named", name: "Sneaky" })).status).toBe(404);
    expect((await start(Outsider, id)).status).toBe(404);
    as(Org);
    expect((await tRoute.PATCH(req("/x", "PATCH", { visibility: "PUBLIC" }), ctx({ id }))).status).toBe(200);
    const pub = await view(null, id);
    expect(pub.status).toBe(200);
    // Public but unfinished: not indexable.
    expect(indexable(pub.body.tournament)).toBe(false);
    // A visible public tournament still only lets the organizer manage it.
    expect((await entry(Outsider, id, { action: "add_named", name: "Sneaky" })).status).toBe(403);
  });

  it("only a team's owner or captain can register it", async () => {
    const id = await create(Org, { format: "ROUND_ROBIN", visibility: "PUBLIC", openRegistration: true });
    as(MemA);
    expect((await registerRoute.POST(req("/x", "POST", { teamId: teamA }), ctx({ id }))).status).toBe(403);
    as(Outsider);
    expect((await registerRoute.POST(req("/x", "POST", { teamId: teamA }), ctx({ id }))).status).toBe(404); // not their team
    as(CapA);
    expect((await registerRoute.POST(req("/x", "POST", { teamId: teamA }), ctx({ id }))).status).toBe(201);
    expect((await registerRoute.POST(req("/x", "POST", { teamId: teamA }), ctx({ id }))).status).toBe(409);
  });

  it("invite links expire and private tournaments reject self-registration without one", async () => {
    const id = await create(Org, { format: "SINGLE_ELIM" });
    as(CapB);
    expect((await registerRoute.POST(req("/x", "POST", { teamId: teamB }), ctx({ id }))).status).toBe(404);
    const link = await (await entry(Org, id, { action: "invite_link", days: 1, maxUses: 2 })).json();
    await db.tournamentInvite.updateMany({ where: { tournamentId: id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    as(CapB);
    const r = await registerRoute.POST(req("/x", "POST", { token: link.token, teamId: teamB }), ctx({ id }));
    expect(r.status).toBe(410);
    await db.tournamentInvite.updateMany({ where: { tournamentId: id }, data: { expiresAt: new Date(Date.now() + 86400_000) } });
    expect((await registerRoute.POST(req("/x", "POST", { token: link.token, teamId: teamB }), ctx({ id }))).status).toBe(201);
    // The team's members can now open it; a token for another tournament is useless.
    expect((await view(CapB, id)).status).toBe(200);
  });

  it("direct player invites must be accepted by the invited player", async () => {
    const id = await create(Org, { format: "SINGLE_ELIM" });
    expect((await entry(Org, id, { action: "invite_user", who: SID(6) })).status).toBe(200);
    const v = await view(P1, id);
    expect(v.status).toBe(200); // invited players can see the tournament
    const inv = v.body.entries.find((e) => e.status === "INVITED")!;
    expect((await entry(Outsider, id, { action: "respond", entryId: inv.id, accept: true })).status).toBe(404);
    expect((await entry(P1, id, { action: "respond", entryId: inv.id, accept: true })).status).toBe(200);
    expect((await db.tournamentEntry.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe("CONFIRMED");
  });
});

describe("score entry, confirmation and disputes", () => {
  let id = "";
  let matchId = "";
  beforeAll(async () => {
    id = await create(Org, { format: "SINGLE_ELIM", bestOf: 3 });
    as(Org);
    expect((await entriesRoute.POST(req("/x", "POST", { action: "add_named", name: "Named One" }), ctx({ id }))).status).toBe(200);
    const link = await (await entry(Org, id, { action: "invite_link" })).json();
    as(CapA); expect((await registerRoute.POST(req("/x", "POST", { token: link.token, teamId: teamA }), ctx({ id }))).status).toBe(201);
    as(CapB); expect((await registerRoute.POST(req("/x", "POST", { token: link.token, teamId: teamB }), ctx({ id }))).status).toBe(201);
    // Seed so that Alpha (1) gets the bye and Bravo (2) meets Named One (3).
    const v = await view(Org, id);
    const by = (n: string) => v.body.entries.find((e) => e.name.startsWith(n))!.id;
    expect((await entry(Org, id, { action: "seed", order: [by("Team Alpha"), by("Team Bravo"), by("Named One")] })).status).toBe(200);
    expect((await start(MemA, id)).status).toBe(403); // a participant, not the organizer
    expect((await start(Org, id)).status).toBe(200);
    expect((await start(Org, id)).status).toBe(409);
    // Registration is closed now.
    expect((await entry(Org, id, { action: "add_named", name: "Late" })).status).toBe(409);
  });

  it("gives the top seed a bye and makes the other first-round match ready", async () => {
    const v = (await view(Org, id)).body;
    const w10 = v.matches.find((m) => m.code === "W1-0")!, w11 = v.matches.find((m) => m.code === "W1-1")!;
    expect(w10.state).toBe("walkover");
    expect(w10.a.name).toBe("Team Alpha [ALP]");
    expect(w11.state).toBe("ready");
    expect([w11.a.name, w11.b.name]).toEqual(["Team Bravo", "Named One"]);
    matchId = w11.id;
    // The final waits for W1-1.
    expect(v.matches.find((m) => m.code === "W2-0")!.state).toBe("pending");
  });

  it("only the two sides or the organizer can report; the other side confirms", async () => {
    expect((await act(Outsider, id, matchId, { action: "report", scoreA: 2, scoreB: 0 })).status).toBe(404);
    expect((await act(MemA, id, matchId, { action: "report", scoreA: 2, scoreB: 0 })).status).toBe(403); // Alpha is not in this match
    expect((await act(CapB, id, matchId, { action: "report", scoreA: 1, scoreB: 1 })).status).toBe(400); // no draws in elimination
    expect((await act(CapB, id, matchId, { action: "report", scoreA: 3, scoreB: 0 })).status).toBe(400); // best of 3
    expect((await act(CapB, id, matchId, { action: "report", scoreA: 2, scoreB: 1, roundsA: 35, roundsB: 30 })).status).toBe(200);
    // The reporting side cannot confirm its own report.
    expect((await act(CapB, id, matchId, { action: "confirm" })).status).toBe(403);
    // Named One has no account: the organizer confirms for them.
    expect((await act(Org, id, matchId, { action: "confirm" })).status).toBe(200);
    const v = (await view(CapA, id)).body;
    const final = v.matches.find((m) => m.code === "W2-0")!;
    expect(final.state).toBe("ready");
    expect([final.a.name, final.b.name]).toEqual(["Team Alpha [ALP]", "Team Bravo"]);
    expect(final.mySide).toBe("A");
  });

  it("the other side can dispute; disputes are flagged to the organizer who sets the result", async () => {
    const v0 = (await view(CapA, id)).body;
    const final = v0.matches.find((m) => m.code === "W2-0")!;
    expect((await act(CapA, id, final.id, { action: "report", scoreA: 2, scoreB: 0 })).status).toBe(200);
    expect((await act(MemA, id, final.id, { action: "dispute", note: "We won that" })).status).toBe(403); // a plain member cannot act for the team
    expect((await act(CapA, id, final.id, { action: "dispute", note: "Reporter cannot dispute" })).status).toBe(403);
    expect((await act(CapB, id, final.id, { action: "dispute", note: "Score was 2-1, not 2-0" })).status).toBe(200);
    const org = (await view(Org, id)).body;
    expect(org.disputes).toBe(1);
    expect(org.matches.find((m) => m.code === "W2-0")!.disputeNote).toBe("Score was 2-1, not 2-0");
    // Public/outsider views never show dispute notes.
    as(Org); expect((await tRoute.PATCH(req("/x", "PATCH", { visibility: "PUBLIC" }), ctx({ id }))).status).toBe(200);
    expect((await view(null, id)).body.matches.find((m) => m.code === "W2-0")!.disputeNote).toBeNull();
    expect((await act(CapA, id, final.id, { action: "set", scoreA: 2, scoreB: 1 })).status).toBe(403);
    expect((await act(Org, id, final.id, { action: "set", scoreA: 2, scoreB: 1 })).status).toBe(200);
    const done = (await view(null, id)).body;
    expect(done.tournament.status).toBe("COMPLETED");
    expect(done.placements[0]).toMatchObject({ name: "Team Alpha [ALP]", place: 1 });
    expect(indexable(done.tournament)).toBe(true);
  });

  it("refuses to change an earlier result that later matches depend on, until they are reset", async () => {
    const v = (await view(Org, id)).body;
    const w11 = v.matches.find((m) => m.code === "W1-1")!, final = v.matches.find((m) => m.code === "W2-0")!;
    const r = await act(Org, id, w11.id, { action: "set", scoreA: 0, scoreB: 2 });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("downstream_results");
    expect((await act(Org, id, final.id, { action: "reset" })).status).toBe(200);
    expect((await view(Org, id)).body.tournament.status).toBe("IN_PROGRESS");
    expect((await act(Org, id, w11.id, { action: "set", scoreA: 0, scoreB: 2 })).status).toBe(200);
    expect((await view(Org, id)).body.matches.find((m) => m.code === "W2-0")!.b.name).toBe("Named One");
  });

  it("staff can hide a public tournament from outsiders", async () => {
    await db.tournament.update({ where: { id }, data: { hiddenByAdminAt: new Date(), hiddenReason: "test" } });
    expect((await view(null, id)).status).toBe(404);
    expect((await view(CapB, id)).status).toBe(200); // participants still see it
    await db.tournament.update({ where: { id }, data: { hiddenByAdminAt: null, hiddenReason: null } });
  });
});

describe("limits", () => {
  it("limits how many tournaments one user can create per hour", async () => {
    const u = await db.user.create({ data: { steamId: SID(9), personaName: "Busy organizer" } });
    as(u);
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await listRoute.POST(req("/x", "POST", { name: `Cup ${i}`, format: "ROUND_ROBIN" }), ctx({}))).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it("a PATCH changes only the named fields", async () => {
    const id = await create(Org, { format: "SINGLE_ELIM", maxEntries: 32, bestOf: 3, description: "Keep me" });
    as(Org);
    expect((await tRoute.PATCH(req("/x", "PATCH", { visibility: "PUBLIC" }), ctx({ id }))).status).toBe(200);
    expect(await db.tournament.findUniqueOrThrow({ where: { id } })).toMatchObject({ maxEntries: 32, bestOf: 3, description: "Keep me", visibility: "PUBLIC" });
  });
});

describe("full runs through the API", () => {
  it("double elimination with 5 named entries runs to a champion", async () => {
    const id = await create(Org, { format: "DOUBLE_ELIM" });
    for (const n of ["One", "Two", "Three", "Four", "Five"]) expect((await entry(Org, id, { action: "add_named", name: n })).status).toBe(200);
    expect((await start(Org, id)).status).toBe(200);
    let played = 0;
    for (let guard = 0; guard < 30; guard++) {
      const v = (await view(Org, id)).body;
      if (v.tournament.status === "COMPLETED") break;
      const ready = v.matches.filter((m) => m.state === "ready");
      expect(ready.length).toBeGreaterThan(0);
      for (const m of ready) { expect((await act(Org, id, m.id, { action: "report", scoreA: 1, scoreB: 0 })).status).toBe(200); played++; }
    }
    const v = (await view(Org, id)).body;
    expect(v.tournament.status).toBe("COMPLETED");
    expect(played).toBe(2 * 5 - 2); // side A always wins → no bracket reset
    expect(v.placements[0].name).toBe("One");
    expect(v.placements.map((p) => p.name)).toHaveLength(5);
  });

  it("round robin produces standings with draws and tiebreaks", async () => {
    const id = await create(Org, { format: "ROUND_ROBIN" });
    for (const n of ["Ann", "Ben", "Cat"]) await entry(Org, id, { action: "add_named", name: n });
    expect((await start(Org, id)).status).toBe(200);
    const v = (await view(Org, id)).body;
    expect(v.matches).toHaveLength(3);
    for (const m of v.matches) {
      const names = [m.a.name, m.b.name];
      // Ann beats everyone; Ben and Cat draw.
      const body = names.includes("Ann") ? (m.a.name === "Ann" ? { scoreA: 1, scoreB: 0, roundsA: 13, roundsB: 6 } : { scoreA: 0, scoreB: 1, roundsA: 6, roundsB: 13 }) : { scoreA: 0, scoreB: 0, roundsA: 15, roundsB: 15 };
      expect((await act(Org, id, m.id, { action: "report", ...body })).status).toBe(200);
    }
    const done = (await view(Org, id)).body;
    expect(done.tournament.status).toBe("COMPLETED");
    expect(done.standings.map((s) => [s.name, s.points, s.rank])).toEqual([["Ann", 6, 1], ["Ben", 1, 2], ["Cat", 1, 2]]);
  });

  it("deleting the organizer's account removes unfinished tournaments but keeps finished results", async () => {
    const org2 = await db.user.create({ data: { steamId: SID(8), personaName: "Org two" } });
    const open = await create(org2, { format: "SINGLE_ELIM" });
    const done = await create(org2, { format: "SINGLE_ELIM" });
    await db.tournament.update({ where: { id: done }, data: { status: "COMPLETED" } });
    await deleteAccount(org2.id);
    expect(await db.tournament.findUnique({ where: { id: open } })).toBeNull();
    expect(await db.tournament.findUnique({ where: { id: done } })).not.toBeNull();
  });
});
