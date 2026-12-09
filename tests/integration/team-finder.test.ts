import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.52" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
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
import * as finderRoute from "@/app/api/team-finder/route";
import * as meRoute from "@/app/api/team-finder/me/route";
import * as contactRoute from "@/app/api/team-finder/contact/route";
import * as respondRoute from "@/app/api/team-finder/contact/[id]/route";
import * as blockRoute from "@/app/api/team-finder/block/route";
import * as reportRoute from "@/app/api/community/report/route";
import { CONTACT_LIMITS } from "@/lib/community/finder";
import { communitySubject, setCommunityHidden } from "@/lib/community/moderation";
import { stripLinks } from "@/lib/community/text";
import { deleteAccount, exportUserData } from "@/lib/account";

const SID = (n: number) => `765611980000${String(94000 + n)}`;
const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(new URL(url, "http://localhost:3000"), { method, headers: { origin: "http://localhost:3000", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
const as = (u: User | null) => { auth.user = u ? { id: u.id, role: u.role } : null; };

const LISTING = (over: Record<string, unknown> = {}) => ({
  visibility: "PUBLIC", region: "EU West", languages: ["English", "German"], skillKind: "premier", skillValue: "15,000",
  maps: ["mirage", "inferno"], roles: ["AWPer"], availability: [{ day: 4, from: "19:00", to: "23:00" }], timezone: "Europe/Berlin",
  goal: "competitive", lookingFor: "team", about: "Calm AWPer, comms in English. Add me at https://evil.example/x", discordHandle: "other_handle", ...over,
});

let users: User[] = [];
const U = (i: number) => users[i];
const listingOf = async (u: User) => (await db.teamFinderListing.findUniqueOrThrow({ where: { userId: u.id } })).id;

async function wipe() {
  const us = await db.user.findMany({ where: { steamId: { startsWith: "765611980000940" } }, select: { id: true } });
  const ids = us.map((u) => u.id);
  await db.teamFinderListing.deleteMany({ where: { userId: { in: ids } } });
  await db.teamContactRequest.deleteMany({ where: { OR: [{ fromUserId: { in: ids } }, { toUserId: { in: ids } }] } });
  await db.communityBlock.deleteMany({ where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] } });
  await db.abuseReport.deleteMany({ where: { reporterUserId: { in: ids } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "tf-" } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "community-report:" } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

async function put(u: User, body: unknown) {
  as(u);
  return finderRoute.PUT(req("/api/team-finder", "PUT", body), ctx({}));
}
async function send(from: User, to: User, message = "Hi, I play rifle and IGL, want to try a scrim this week?") {
  as(from);
  return contactRoute.POST(req("/api/team-finder/contact", "POST", { listingId: await listingOf(to), message }), ctx({}));
}

beforeAll(async () => {
  await wipe();
  users = [];
  for (let i = 0; i < 16; i++) users.push(await db.user.create({ data: { steamId: SID(i), personaName: `Finder ${i}` } }));
  // Everyone except 0 has a public listing; 1 = "the recipient" with a private Discord handle.
  for (let i = 1; i < 16; i++) expect((await put(U(i), LISTING({ skillValue: `${10000 + i}`, ...(i === 1 ? { discordHandle: "secret_awper" } : {}) }))).status).toBe(200);
});
afterAll(wipe);
beforeEach(async () => { await db.rateLimit.deleteMany({ where: { key: { startsWith: "tf-contact:" } } }); });

describe("listing", () => {
  it("validates input, strips links from the bio and labels skill as self-declared", async () => {
    expect((await put(U(0), LISTING({ region: "Mars" }))).status).toBe(400);
    expect((await put(U(0), LISTING({ timezone: "Not/AZone" }))).status).toBe(400);
    expect((await put(U(0), LISTING({ availability: [{ day: 1, from: "22:00", to: "20:00" }] }))).status).toBe(400);
    expect((await put(U(0), LISTING({ visibility: "HIDDEN" }))).status).toBe(200);
    as(U(0));
    const me = await (await meRoute.GET(req("/x", "GET"), ctx({}))).json();
    expect(me.listing.about).toContain("[link removed]");
    expect(me.listing.about).not.toContain("evil.example");
    expect(me.listing.discordHandle).toBe("other_handle"); // the owner sees their own handle
  });

  it("search never exposes contact details or SteamIDs", async () => {
    as(U(5));
    const r = await (await finderRoute.GET(req("/api/team-finder?region=EU%20West", "GET"), ctx({}))).json();
    expect(r.listings.length).toBeGreaterThan(5);
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/secret_awper|other_handle/);
    expect(text).not.toContain("7656119800009");
    expect(text).not.toContain("discord");
    expect(r.listings[0].skill.label).toMatch(/self-declared/);
  });

  it("respects visibility: hidden only for the owner, signed-in-only hidden from anonymous visitors", async () => {
    await put(U(2), LISTING({ visibility: "SIGNED_IN" }));
    await put(U(3), LISTING({ visibility: "HIDDEN" }));
    const l2 = await listingOf(U(2)), l3 = await listingOf(U(3));
    as(null);
    const anon = (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((l: { id: string }) => l.id);
    expect(anon).not.toContain(l2);
    expect(anon).not.toContain(l3);
    as(U(4));
    const signed = (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((l: { id: string }) => l.id);
    expect(signed).toContain(l2);
    expect(signed).not.toContain(l3);
    // A hidden listing cannot be contacted either.
    expect((await send(U(4), U(3))).status).toBe(404);
    await put(U(2), LISTING()); await put(U(3), LISTING());
  });

  it("filters by map, role, language, goal and day", async () => {
    await put(U(6), LISTING({ maps: ["nuke"], roles: ["Support"], languages: ["Polish"], goal: "casual", availability: [{ day: 0, from: "10:00", to: "12:00" }] }));
    as(U(7));
    const q = async (qs: string) => (await (await finderRoute.GET(req(`/api/team-finder?${qs}`, "GET"), ctx({}))).json()).listings.map((l: { id: string }) => l.id);
    const l6 = await listingOf(U(6));
    expect(await q("map=nuke")).toEqual([l6]);
    expect(await q("role=Support")).toEqual([l6]);
    expect(await q("language=Polish")).toEqual([l6]);
    expect(await q("day=0")).toEqual([l6]);
    expect(await q("goal=casual")).toContain(l6);
    expect(await q("goal=competitive")).not.toContain(l6);
    expect((await finderRoute.GET(req("/api/team-finder?map=notamap", "GET"), ctx({}))).status).toBe(400);
  });
});

describe("contact requests and privacy", () => {
  it("reveals contact only after acceptance, only what was chosen, and only to the sender", async () => {
    const r = await send(U(8), U(1), "Hello! Saw your listing, join me at discord.gg/abcdef or www.spam.example for scrims tonight");
    expect(r.status).toBe(201);
    expect((await r.json()).linksRemoved).toBe(2);
    as(U(8));
    let out = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).contacts.outgoing[0];
    expect(out.status).toBe("PENDING");
    expect(out.revealed).toBeNull();
    expect(JSON.stringify(out)).not.toContain("secret_awper");
    expect(out.message).not.toMatch(/discord\.gg|spam\.example/);

    as(U(1));
    const inbox = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).contacts.incoming;
    const reqId = inbox.find((x: { from: { personaName: string } }) => x.from.personaName === "Finder 8").id;
    // Someone else cannot answer it.
    as(U(9));
    expect((await respondRoute.POST(req("/x", "POST", { action: "accept", shareSteam: true, shareDiscord: true }), ctx({ id: reqId }))).status).toBe(404);
    as(U(1));
    expect((await respondRoute.POST(req("/x", "POST", { action: "accept", shareSteam: false, shareDiscord: false }), ctx({ id: reqId }))).status).toBe(400);
    expect((await respondRoute.POST(req("/x", "POST", { action: "accept", shareSteam: false, shareDiscord: true }), ctx({ id: reqId }))).status).toBe(200);

    as(U(8));
    out = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).contacts.outgoing[0];
    expect(out.status).toBe("ACCEPTED");
    expect(out.revealed).toEqual({ discord: "secret_awper" }); // Steam profile not shared because it was not chosen
    // A third user who never got accepted sees nothing.
    as(U(9));
    expect(JSON.stringify(await (await meRoute.GET(req("/x", "GET"), ctx({}))).json())).not.toContain("secret_awper");
  });

  it("suppresses duplicates and enforces the decline cool-down", async () => {
    expect((await send(U(10), U(2))).status).toBe(201);
    const dup = await send(U(10), U(2), "Another different message, please answer me soon!");
    expect(dup.status).toBe(409);
    expect((await dup.json()).code).toBe("duplicate");
    const id = (await db.teamContactRequest.findFirstOrThrow({ where: { fromUserId: U(10).id, toUserId: U(2).id } })).id;
    as(U(2));
    expect((await respondRoute.POST(req("/x", "POST", { action: "decline" }), ctx({ id }))).status).toBe(200);
    const again = await send(U(10), U(2), "Please reconsider, I am a good teammate!!");
    expect(again.status).toBe(409);
    expect((await again.json()).code).toBe("declined");
  });

  it("rejects messages that are too short once links are removed, and your own listing", async () => {
    expect((await send(U(11), U(3), "https://x.com")).status).toBe(400);
    expect((await send(U(3), U(3))).status).toBe(400);
  });

  it("caps identical messages sent to many players", async () => {
    const msg = "Looking for a team, DM me please, I am Premier 15k rifler";
    for (const i of [2, 3, 4]) expect((await send(U(12), U(i), msg)).status).toBe(201);
    const r = await send(U(12), U(5), msg);
    expect(r.status).toBe(429);
    expect((await r.json()).code).toBe("duplicate_message");
  });

  it("enforces the burst limit and the daily cap", async () => {
    const sender = U(13);
    let i = 1, sent = 0;
    // Burst: the 6th request inside ten minutes is refused.
    for (; sent < CONTACT_LIMITS.burstPer10Min; i++) { if (i === 13) continue; expect((await send(sender, U(i), `Personal note number ${i} for you, let's play`)).status).toBe(201); sent++; }
    const burst = await send(sender, U(i), `Personal note number ${i} for you, let's play`);
    expect(burst.status).toBe(429);
    expect((await burst.json()).code).toBe("rate_limited");
    // Daily cap: with the burst window cleared, sends continue until 10 in 24 hours.
    for (; sent < CONTACT_LIMITS.perDay; i++) {
      if (i === 13) continue;
      await db.rateLimit.deleteMany({ where: { key: `tf-contact:${sender.id}` } });
      expect((await send(sender, U(i), `Personal note number ${i} for you, let's play`)).status).toBe(201); sent++;
    }
    await db.rateLimit.deleteMany({ where: { key: `tf-contact:${sender.id}` } });
    const cap = await send(sender, U(15), "One more personal message to you please");
    expect(cap.status).toBe(429);
    expect((await cap.json()).code).toBe("daily_cap");
  });
});

describe("blocks and reports", () => {
  it("a block hides both listings from each other and blocks contact, without disclosing it", async () => {
    const l14 = await listingOf(U(14));
    as(U(9));
    expect((await blockRoute.POST(req("/x", "POST", { listingId: l14 }), ctx({}))).status).toBe(200);
    const seen = (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((l: { id: string }) => l.id);
    expect(seen).not.toContain(l14);
    // The blocked user cannot see or contact the blocker either; the answer is a plain 404.
    as(U(14));
    const seen2 = (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((l: { id: string }) => l.id);
    expect(seen2).not.toContain(await listingOf(U(9)));
    const r = await send(U(14), U(9));
    expect(r.status).toBe(404);
    // Unblock restores visibility.
    as(U(9));
    const blocks = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).blocks;
    expect(blocks[0].personaName).toBe("Finder 14");
    expect((await blockRoute.DELETE(req(`/x?id=${blocks[0].id}`, "DELETE"), ctx({}))).status).toBe(200);
    expect((await send(U(14), U(9))).status).toBe(201);
  });

  it("blocking after acceptance withdraws shared contact details", async () => {
    expect((await send(U(15), U(1), "Hey there, want to queue Premier together tonight?")).status).toBe(201);
    const r = await db.teamContactRequest.findFirstOrThrow({ where: { fromUserId: U(15).id, toUserId: U(1).id } });
    as(U(1));
    await respondRoute.POST(req("/x", "POST", { action: "accept", shareSteam: true, shareDiscord: true }), ctx({ id: r.id }));
    expect((await blockRoute.POST(req("/x", "POST", { requestId: r.id }), ctx({}))).status).toBe(200);
    as(U(15));
    const out = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).contacts.outgoing.find((x: { id: string }) => x.id === r.id);
    expect(out.revealed).toBeNull();
  });

  it("reports go to the abuse queue; only the recipient can report a message", async () => {
    const r = await db.teamContactRequest.findFirstOrThrow({ where: { toUserId: U(1).id, fromUserId: U(8).id } });
    as(U(4));
    expect((await reportRoute.POST(req("/x", "POST", { kind: "contact", id: r.id, reason: "spam" }), ctx({}))).status).toBe(404);
    as(U(1));
    const ok = await reportRoute.POST(req("/x", "POST", { kind: "contact", id: r.id, reason: "spam", message: "unsolicited links" }), ctx({}));
    expect(ok.status).toBe(201);
    const row = await db.abuseReport.findFirstOrThrow({ where: { reporterUserId: U(1).id, subjectRef: `contact:${r.id}` } });
    expect(row.subjectType).toBe("team_finder");
    expect(row.message).toContain("Reported contact request message");
    as(U(4));
    expect((await reportRoute.POST(req("/x", "POST", { kind: "listing", id: await listingOf(U(5)), reason: "harassment" }), ctx({}))).status).toBe(201);
  });
});

describe("staff moderation", () => {
  it("hiding a reported listing removes it from search; the owner sees why; restoring brings it back", async () => {
    const l = await listingOf(U(5));
    const rep = await db.abuseReport.findFirstOrThrow({ where: { subjectRef: `listing:${l}` } });
    const subject = await communitySubject(rep.subjectRef);
    expect(subject).toMatchObject({ kind: "listing", exists: true, hidden: false, user: { personaName: "Finder 5" } });
    await setCommunityHidden("listing", l, true, "Advertising boosting services");
    as(U(6));
    const ids = async () => (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((x: { id: string }) => x.id);
    expect(await ids()).not.toContain(l);
    expect((await send(U(6), U(5))).status).toBe(404);
    as(U(5));
    const mine = (await (await meRoute.GET(req("/x", "GET"), ctx({}))).json()).listing;
    expect(mine).toMatchObject({ hiddenByAdmin: true, hiddenReason: "Advertising boosting services" });
    // Editing the listing does not lift a moderation hide.
    await put(U(5), LISTING());
    as(U(6));
    expect(await ids()).not.toContain(l);
    await setCommunityHidden("listing", l, false, "Appeal accepted");
    expect(await ids()).toContain(l);
  });
});

describe("deletion and export", () => {
  it("deleting the listing removes it from search immediately", async () => {
    const l = await listingOf(U(7));
    as(U(7));
    expect((await finderRoute.DELETE(req("/x", "DELETE"), ctx({}))).status).toBe(200);
    as(U(5));
    const seen = (await (await finderRoute.GET(req("/api/team-finder", "GET"), ctx({}))).json()).listings.map((x: { id: string }) => x.id);
    expect(seen).not.toContain(l);
  });

  it("account export includes the listing; account deletion removes listing, requests and blocks", async () => {
    const data = await exportUserData(U(1).id);
    expect(data.community.teamFinderListing?.discordHandle).toBe("secret_awper");
    expect(data.community.contactRequestsReceived.length).toBeGreaterThan(0);
    await deleteAccount(U(1).id);
    expect(await db.teamFinderListing.count({ where: { userId: U(1).id } })).toBe(0);
    expect(await db.teamContactRequest.count({ where: { OR: [{ fromUserId: U(1).id }, { toUserId: U(1).id }] } })).toBe(0);
    expect(await db.communityBlock.count({ where: { OR: [{ blockerId: U(1).id }, { blockedId: U(1).id }] } })).toBe(0);
  });
});

describe("link stripping", () => {
  it("removes URLs, bare domains and invite links", () => {
    expect(stripLinks("see https://a.b/c and www.x.org, t.me/abc, discord.gg/xyz, plain text").text).toBe("see [link removed] and [link removed], [link removed], [link removed], plain text");
    expect(stripLinks("I am 1.5 sens at 800 dpi, e.g. fine").removed).toBe(0);
  });
});
