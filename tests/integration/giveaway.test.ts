import { JANUARY_FINAL, monthDraws, SERIES_PRIZES } from "@/lib/giveaway-calendar";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as usage from "@/lib/usage";
import * as settings from "@/lib/settings";
import { runGiveawayCampaign, campaignToken, checkCampaignToken, campaignCopy, stopGiveawayMail } from "@/lib/giveaway-campaign";
import { sendWinnerNotice } from "@/lib/email";
vi.mock("@/lib/email", () => ({ sendWinnerNotice: vi.fn(async () => false) }));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.20" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));

/** Synthetic Steam display names, keyed by SteamID64. `steamDown` simulates an outage. */
const steam = { names: new Map<string, string>(), down: false, calls: [] as string[][] };
vi.mock("@/lib/steam/api", () => ({
  fetchSummaries: async (ids: string[]) => {
    steam.calls.push(ids);
    if (steam.down) throw new Error("steam request failed");
    return ids.filter((id) => steam.names.has(id)).map((id) => ({ steamId: id, personaName: steam.names.get(id)!, profileUrl: "", avatar: null, visibility: 3, timeCreated: null, countryCode: null }));
  },
}));

import type { Giveaway, Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { decrypt } from "@/lib/crypto";
import { steamId64ToAccountId } from "@/lib/steam/ids";
import {
  claimDailyTicket, claimPrize, notifyWinner, recordWinnerReply, claimDeadline, ENTRY_SCHEMA, closeGiveaway, disqualifyEntry, drawWinners, ensureDefaultGiveaway, enterGiveaway, exportEntries, giveawayStats, hasBonusTag, isOpen,
  listEntries, markDelivered, parseTradeUrl, publicGiveaway, purgeGiveawayContactData, recheckBonus, redrawOne, reinstateEntry, revealContact, ticketsOf, updateEntry,
  updateGiveaway, viewOwnEntry, weightedDraw, withdrawEntry, type Actor,
} from "@/lib/giveaway";

const SID = (n: number) => `765611980000${String(80000 + n)}`; // synthetic 7656119800008xxxx
const tradeUrl = (steamId: string, token = "AbCd_-12") => `https://steamcommunity.com/tradeoffer/new/?partner=${steamId64ToAccountId(steamId)}&token=${token}`;
const emailOf = (n: number) => `player${n}@example.test`;
const ADMIN: Actor = { id: "synthetic-admin", role: "ADMIN" };
const R = "Synthetic test reason";

async function wipe() {
  await db.giveaway.deleteMany({}); // test database only; entries cascade
  await db.user.deleteMany({ where: { steamId: { startsWith: "7656119800008" } } });
  await db.user.deleteMany({ where: { steamId: "email:gw-test@example.test" } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "gw:" } } });
}
async function mkUser(n: number, name = `Player ${n}`, extra: Partial<User> = {}): Promise<User> {
  steam.names.set(SID(n), name);
  return db.user.create({ data: { steamId: SID(n), personaName: name, ...(extra as object) } });
}
async function mkGiveaway(extra: Partial<Giveaway> = {}): Promise<Giveaway> {
  return db.giveaway.create({ data: { slug: `test-gw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: "Synthetic giveaway", prizeText: "Synthetic prize", winnersCount: 3, startsAt: new Date(Date.now() - 3600_000), endsAt: new Date(Date.now() + 3600_000), status: "LIVE", ...(extra as object) } });
}
const enter = (u: User, n: number, over: Record<string, unknown> = {}) =>
  enterGiveaway(u, ENTRY_SCHEMA.parse({ email: emailOf(n), tradeUrl: tradeUrl(u.steamId), acceptRules: true, confirmEligible: true, ...over }), `iphash-${n}`);
const rejects = async (p: Promise<unknown>, status: number, code?: string) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(HttpError);
  expect((e as HttpError).status).toBe(status);
  if (code) expect((e as HttpError).code).toBe(code);
};
const auditText = async (subjectId: string) => JSON.stringify(await db.auditLog.findMany({ where: { subjectId } }));

beforeAll(wipe);
afterAll(wipe);
beforeEach(() => { steam.down = false; steam.calls = []; });

describe("giveaway: pure rules", () => {
  it("accepts only a strict Steam trade link that belongs to the signed-in account", () => {
    const me = SID(1), other = SID(2);
    expect(parseTradeUrl(tradeUrl(me), me)).toBe(tradeUrl(me));
    expect(parseTradeUrl(`  ${tradeUrl(me).replace("&", "&amp;")} `, me)).toBe(tradeUrl(me));
    const bad = (url: string, code: string, id = me) => {
      let err: unknown = null;
      try { parseTradeUrl(url, id); } catch (e) { err = e; }
      expect(err, url).toBeInstanceOf(HttpError);
      expect((err as HttpError).code).toBe(code);
    };
    bad(tradeUrl(other), "trade_url_mismatch");
    bad(tradeUrl(me).replace("https://", "http://"), "bad_trade_url");
    bad(tradeUrl(me).replace("steamcommunity.com", "steamcommunity.com.example.test"), "bad_trade_url");
    bad(tradeUrl(me).replace("steamcommunity.com", "steamcommunlty.com"), "bad_trade_url");
    bad(tradeUrl(me, "short"), "bad_trade_url");
    bad(tradeUrl(me, "ninechars"), "bad_trade_url");
    bad(tradeUrl(me, "bad!char"), "bad_trade_url");
    bad(`${tradeUrl(me)}&extra=1`, "bad_trade_url");
    bad(`${tradeUrl(me)}#x`, "bad_trade_url");
    bad("https://steamcommunity.com/tradeoffer/new/?token=AbCd_-12&partner=1", "bad_trade_url");
    bad("", "bad_trade_url");
    bad(tradeUrl(me), "steam_required", "email:someone@example.test");
  });

  it("detects the name tag case-insensitively and counts tickets as 1 + bonus", () => {
    expect(hasBonusTag("xX cs2police.COM Xx", "CS2Police.com")).toBe(true);
    expect(hasBonusTag("CS2Police", "CS2Police.com")).toBe(false);
    expect(hasBonusTag(null, "CS2Police.com")).toBe(false);
    expect(hasBonusTag("anything", "  ")).toBe(false);
    expect(ticketsOf({ bonusTickets: 0 })).toBe(1);
    expect(ticketsOf({ bonusTickets: 5 })).toBe(6);
  });

  it("is open only while LIVE and inside the entry period", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    const g = { status: "LIVE" as const, startsAt: new Date("2026-12-01T00:00:00Z"), endsAt: new Date("2026-12-31T00:00:00Z") };
    expect(isOpen(g, now)).toBe(true);
    expect(isOpen({ ...g, status: "DRAFT" }, now)).toBe(false);
    expect(isOpen({ ...g, status: "CLOSED" }, now)).toBe(false);
    expect(isOpen({ ...g, startsAt: new Date("2026-12-11T00:00:00Z") }, now)).toBe(false);
    expect(isOpen({ ...g, endsAt: now }, now)).toBe(false);
  });

  it("draws weighted, without replacement, and never more than the pool holds", () => {
    const pool = ["a", "b", "c", "d"].map((item, i) => ({ item, weight: i + 1 })); // a:1 b:2 c:3 d:4
    // Deterministic source: always the first remaining ticket, then the last remaining ticket.
    expect(weightedDraw(pool, 2, () => 0)).toEqual(["a", "b"]);
    expect(weightedDraw(pool, 2, (n) => n - 1)).toEqual(["d", "c"]);
    const all = weightedDraw(pool, 10);
    expect(all).toHaveLength(4);
    expect(new Set(all).size).toBe(4);
    expect(weightedDraw([{ item: "x", weight: 0 }, { item: "y", weight: 2 }], 2)).toEqual(["y"]);
    expect(weightedDraw([], 3)).toEqual([]);
    // The total passed to the random source shrinks by the weight just drawn.
    const totals: number[] = [];
    weightedDraw(pool, 3, (n) => { totals.push(n); return 0; });
    expect(totals).toEqual([10, 9, 7]);
  });

  it("gives a 6-ticket entry about six times the chance of a 1-ticket entry (crypto.randomInt)", () => {
    let six = 0;
    const N = 7000;
    for (let i = 0; i < N; i++) if (weightedDraw([{ item: "bonus", weight: 6 }, { item: "base", weight: 1 }], 1)[0] === "bonus") six++;
    expect(six / N).toBeGreaterThan(0.82); // expected 6/7 ≈ 0.857
    expect(six / N).toBeLessThan(0.89);
  });

  it("requires both confirmations and a valid email, and leaves marketing off unless ticked", () => {
    const base = { email: "Player@Example.test", tradeUrl: "x", acceptRules: true, confirmEligible: true };
    const ok = ENTRY_SCHEMA.parse(base);
    expect(ok.email).toBe("player@example.test");
    expect(ok.marketingOptIn).toBe(false);
    expect(ENTRY_SCHEMA.safeParse({ ...base, acceptRules: false }).success).toBe(false);
    expect(ENTRY_SCHEMA.safeParse({ ...base, confirmEligible: false }).success).toBe(false);
    expect(ENTRY_SCHEMA.safeParse({ email: base.email, tradeUrl: "x" }).success).toBe(false);
    expect(ENTRY_SCHEMA.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
  });
});

describe("giveaway: default and entries", () => {
  it("creates the launch giveaway once, live, with the documented defaults", async () => {
    await db.giveaway.deleteMany({});
    const [a, b] = await Promise.all([ensureDefaultGiveaway(), ensureDefaultGiveaway()]);
    expect(a.id).toBe(b.id);
    expect(await db.giveaway.count()).toBe(1);
    expect(a).toMatchObject({ slug: "christmas-gloves", title: "Christmas Giveaway: win 5 knives + 5 pairs of gloves", winnersCount: 10, status: "LIVE", bonusNameTag: "CS2Police.com", bonusTickets: 5 });
    expect(a.endsAt.toISOString()).toBe("2026-12-31T23:59:00.000Z");
    expect((await ensureDefaultGiveaway()).id).toBe(a.id);
    await db.giveaway.deleteMany({});
  });

  it("lets an eligible Steam account enter once, encrypts contact details and awards the name bonus", async () => {
    const g = await mkGiveaway();
    const plain = await mkUser(1);
    const tagged = await mkUser(2, "ace | cs2police.COM");
    const r1 = await enter(plain, 1);
    const r2 = await enter(tagged, 2, { marketingOptIn: true });
    expect(r1.created).toBe(true);
    expect(r1.entry).toMatchObject({ giveawayId: g.id, bonusTickets: 0, marketingOptIn: false, personaAtEntry: "Player 1", ipHash: "iphash-1" });
    expect(r2.entry).toMatchObject({ bonusTickets: 5, marketingOptIn: true });
    expect(r1.entry.bonusCheckedAt).not.toBeNull();
    expect(r1.entry.emailEnc).not.toContain("example.test");
    expect(r1.entry.tradeUrlEnc).not.toContain("tradeoffer");
    expect(decrypt(r1.entry.emailEnc)).toBe(emailOf(1));
    expect(decrypt(r1.entry.tradeUrlEnc)).toBe(tradeUrl(plain.steamId));
    // Second submit: same entry, nothing new.
    const again = await enter(plain, 1, { email: "other@example.test" });
    expect(again.created).toBe(false);
    expect(again.entry.id).toBe(r1.entry.id);
    expect(await db.giveawayEntry.count({ where: { giveawayId: g.id } })).toBe(2);
    expect(viewOwnEntry(r2.entry)).toMatchObject({ tickets: 6, bonusTickets: 5, email: emailOf(2), disqualified: false, won: false });
  });

  it("refuses non-Steam, restricted, suspended and staff accounts, and someone else's trade link", async () => {
    await mkGiveaway();
    const emailOnly = await db.user.create({ data: { steamId: "email:gw-test@example.test", personaName: "Email admin" } });
    await rejects(enterGiveaway(emailOnly, ENTRY_SCHEMA.parse({ email: emailOf(9), tradeUrl: tradeUrl(SID(1)), acceptRules: true, confirmEligible: true }), "ip-x"), 403, "steam_required");
    await rejects(enter(await mkUser(3, "Restricted", { restrictReporting: true }), 3), 403, "restricted");
    await rejects(enter(await mkUser(4, "Suspended", { state: "SUSPENDED" }), 4), 403, "suspended");
    await rejects(enter(await mkUser(5, "Staff", { role: "SUPPORT" }), 5), 403, "staff");
    const u = await mkUser(6);
    await rejects(enter(u, 6, { tradeUrl: tradeUrl(SID(1)) }), 400, "trade_url_mismatch");
    await rejects(enter(u, 6, { tradeUrl: "https://example.test/tradeoffer/new/?partner=1&token=AbCd_-12" }), 400, "bad_trade_url");
    expect(await db.giveawayEntry.count({ where: { userId: { in: [emailOnly.id, u.id] } } })).toBe(0);
  });

  it("accepts entries only while the giveaway is LIVE and inside its dates", async () => {
    const u = await mkUser(7);
    await db.giveaway.deleteMany({});
    await mkGiveaway({ status: "CLOSED" });
    await rejects(enter(u, 7), 409, "closed");
    await db.giveaway.deleteMany({});
    await mkGiveaway({ endsAt: new Date(Date.now() - 1000) });
    await rejects(enter(u, 7), 409, "closed");
    await db.giveaway.deleteMany({});
    await mkGiveaway({ startsAt: new Date(Date.now() + 60_000) });
    await rejects(enter(u, 7), 409, "closed");
    await db.giveaway.deleteMany({});
    await mkGiveaway({ status: "DRAFT" });
    await rejects(enter(u, 7), 404, "no_giveaway");
    await db.giveaway.deleteMany({});
  });

  it("still accepts the entry when Steam is down, with no bonus until the name is re-checked", async () => {
    const g = await mkGiveaway();
    const u = await mkUser(8, "late cs2police.com");
    steam.down = true;
    const { entry } = await enter(u, 8);
    expect(entry).toMatchObject({ bonusTickets: 0, bonusCheckedAt: null });
    await rejects(recheckBonus(u), 503, "steam_unavailable");
    steam.down = false;
    expect((await recheckBonus(u)).bonusTickets).toBe(5);
    steam.names.set(u.steamId, "renamed");
    const after = await recheckBonus(u);
    expect(after).toMatchObject({ bonusTickets: 0, personaAtEntry: "renamed" });
    await rejects(recheckBonus(u), 429, "rate_limited"); // 3 per 10 minutes: the attempt during the outage counted too
    expect(g.id).toBe(entry.giveawayId);
  });

  it("rate limits entry attempts per IP hash", async () => {
    await mkGiveaway();
    const users = await Promise.all([20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map((n) => mkUser(n)));
    for (let i = 0; i < 10; i++) await enterGiveaway(users[i], ENTRY_SCHEMA.parse({ email: emailOf(20 + i), tradeUrl: tradeUrl(users[i].steamId), acceptRules: true, confirmEligible: true }), "iphash-shared");
    await rejects(enterGiveaway(users[10], ENTRY_SCHEMA.parse({ email: emailOf(30), tradeUrl: tradeUrl(users[10].steamId), acceptRules: true, confirmEligible: true }), "iphash-shared"), 429, "rate_limited");
    const g = (await db.giveaway.findFirstOrThrow({ orderBy: { createdAt: "desc" } }));
    const { rows } = await listEntries(g.id, {}, { skip: 0, take: 50 });
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => r.sharedIp === 10)).toBe(true);
  });

  it("lets the entrant update contact details and withdraw until entries close", async () => {
    const g = await mkGiveaway();
    const u = await mkUser(40);
    await enter(u, 40);
    const upd = await updateEntry(u, { email: "new40@example.test", tradeUrl: tradeUrl(u.steamId, "ZZZZ9999"), marketingOptIn: true });
    expect(decrypt(upd.emailEnc)).toBe("new40@example.test");
    expect(decrypt(upd.tradeUrlEnc)).toContain("token=ZZZZ9999");
    expect(upd.marketingOptIn).toBe(true);
    await rejects(updateEntry(u, { email: "new40@example.test", tradeUrl: tradeUrl(SID(1)) }), 400, "trade_url_mismatch");
    await disqualifyEntry(ADMIN, upd.id, R);
    await rejects(updateEntry(u, { email: "x@example.test", tradeUrl: tradeUrl(u.steamId) }), 409, "disqualified");
    await rejects(withdrawEntry(u), 409, "disqualified"); // cannot dodge a disqualification by re-entering
    await reinstateEntry(ADMIN, upd.id, R);
    await db.giveaway.update({ where: { id: g.id }, data: { status: "CLOSED" } });
    await rejects(updateEntry(u, { email: "x@example.test", tradeUrl: tradeUrl(u.steamId) }), 409, "closed");
    await withdrawEntry(u);
    expect(await db.giveawayEntry.count({ where: { userId: u.id } })).toBe(0);
    await rejects(withdrawEntry(u), 404, "not_found");
  });
});

describe("giveaway: draw", () => {
  let g: Giveaway;
  let users: User[];

  beforeAll(async () => {
    await db.giveaway.deleteMany({});
    g = await mkGiveaway({ winnersCount: 3 });
    // 50..55: six entrants. 50 and 51 carry the tag at entry; 51 removes it before the draw. 55 is disqualified.
    users = [];
    for (const n of [50, 51, 52, 53, 54, 55]) users.push(await mkUser(n, n <= 51 ? `P${n} CS2Police.com` : `P${n}`));
    for (let i = 0; i < users.length; i++) await enter(users[i], 50 + i);
    const e55 = await db.giveawayEntry.findFirstOrThrow({ where: { userId: users[5].id } });
    await disqualifyEntry(ADMIN, e55.id, R);
  });

  it("is refused for roles without giveaway.manage and without a reason", async () => {
    for (const role of ["USER", "ANALYST", "CONTENT_EDITOR", "SUPPORT"] as Role[]) {
      const actor: Actor = { id: `synthetic-${role}`, role };
      await rejects(drawWinners(actor, g.id, R), 403, "forbidden");
      await rejects(closeGiveaway(actor, g.id, R), 403, "forbidden");
      await rejects(redrawOne(actor, g.id, "x", R), 403, "forbidden");
      await rejects(disqualifyEntry(actor, "x", R), 403, "forbidden");
      await rejects(reinstateEntry(actor, "x", R), 403, "forbidden");
      await rejects(markDelivered(actor, "x", ""), 403, "forbidden");
      await rejects(revealContact(actor, "x", R), 403, "forbidden");
      await rejects(exportEntries(actor, g.id, {}, R), 403, "forbidden");
      await rejects(updateGiveaway(actor, g.id, { title: "Changed title" }, R), 403, "forbidden");
    }
    await rejects(drawWinners(ADMIN, g.id, "no"), 400, "reason_required");
    await rejects(revealContact(ADMIN, "x", ""), 400, "reason_required");
  });

  it("cannot draw while entries are open", async () => {
    await rejects(drawWinners(ADMIN, g.id, R), 409, "not_closed");
    expect((await db.giveaway.findUniqueOrThrow({ where: { id: g.id } })).status).toBe("LIVE");
  });

  it("does not draw when Steam is unavailable", async () => {
    await closeGiveaway(ADMIN, g.id, R);
    steam.down = true;
    await rejects(drawWinners(ADMIN, g.id, R), 503, "steam_unavailable");
    const after = await db.giveaway.findUniqueOrThrow({ where: { id: g.id } });
    expect(after.status).toBe("CLOSED");
    expect(after.drawnAt).toBeNull();
    expect(await db.giveawayEntry.count({ where: { giveawayId: g.id, wonAt: { not: null } } })).toBe(0);
    expect(await db.giveawayEntry.count({ where: { giveawayId: g.id, bonusTickets: 5 } })).toBe(2); // bonuses untouched by the outage
  });

  it("re-verifies names, draws exactly once even under concurrent requests, and excludes disqualified entries", async () => {
    steam.names.set(users[1].steamId, "P51 no tag any more");
    const results = await Promise.allSettled([drawWinners(ADMIN, g.id, R), drawWinners(ADMIN, g.id, R), drawWinners(ADMIN, g.id, R)]);
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect((r.reason as HttpError).code).toBe("already_drawn");
    const res = (ok[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof drawWinners>>>).value;
    // 5 eligible entries; only user 50 keeps the bonus: 4 × 1 + 6 = 10 tickets.
    expect(res).toMatchObject({ winners: 3, eligibleEntries: 5, totalTickets: 10 });
    expect(res.bonusRemoved).toBe(1);
    // Only entries holding a bonus were sent to Steam, in one batch per draw attempt.
    for (const call of steam.calls) expect(call.sort()).toEqual([users[0].steamId, users[1].steamId].sort());

    const after = await db.giveaway.findUniqueOrThrow({ where: { id: g.id } });
    expect(after.status).toBe("DRAWN");
    expect(after.drawnAt).not.toBeNull();
    const winners = await db.giveawayEntry.findMany({ where: { giveawayId: g.id, wonAt: { not: null } }, orderBy: { winnerRank: "asc" } });
    expect(winners.map((w) => w.winnerRank)).toEqual([1, 2, 3]);
    expect(new Set(winners.map((w) => w.userId)).size).toBe(3);
    expect(winners.some((w) => w.userId === users[5].id)).toBe(false);
    expect((await db.giveawayEntry.findFirstOrThrow({ where: { userId: users[1].id } })).bonusTickets).toBe(0);
    expect((await db.giveawayEntry.findFirstOrThrow({ where: { userId: users[0].id } })).bonusTickets).toBe(5);

    await rejects(drawWinners(ADMIN, g.id, R), 409, "already_drawn");
    expect(await db.giveawayEntry.count({ where: { giveawayId: g.id, wonAt: { not: null } } })).toBe(3);
    expect(await db.auditLog.count({ where: { action: "giveaway.draw", subjectId: g.id } })).toBe(1);
  });

  it("writes an audit record with counts and no contact details", async () => {
    const text = await auditText(g.id);
    expect(text).toContain("giveaway.draw");
    expect(text).toContain("totalTickets");
    expect(text).not.toContain("example.test");
    expect(text).not.toContain("tradeoffer");
    expect(text).not.toContain("token=");
  });

  it("keeps the winner list private even after a draw", async () => {
    const pub = (await publicGiveaway())!;
    expect(pub.status).toBe("DRAWN");
    expect(pub.open).toBe(false);
    expect(pub.entryCount).toBe(5);
    expect(pub.winners).toEqual([]);
    const text = JSON.stringify(pub);
    expect(text).not.toContain("example.test");
    expect(text).not.toContain("tradeoffer");
    expect(text).not.toContain("7656119800008");
  });

  it("replaces one winner with a new draw that takes the same rank", async () => {
    const w2 = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, winnerRank: 2 } });
    await rejects(redrawOne(ADMIN, g.id, w2.id, ""), 400, "reason_required");
    const loser = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, wonAt: null, disqualifiedAt: null } });
    await rejects(redrawOne(ADMIN, g.id, loser.id, R), 409, "not_winner");
    await rejects(disqualifyEntry(ADMIN, w2.id, R), 409, "winner");

    const r = await redrawOne(ADMIN, g.id, w2.id, "Did not respond within 7 days");
    expect(r).toMatchObject({ replacedEntryId: w2.id, rank: 2 });
    expect(r.newWinnerEntryId).not.toBe(w2.id);
    const old = await db.giveawayEntry.findUniqueOrThrow({ where: { id: w2.id } });
    expect(old).toMatchObject({ wonAt: null, winnerRank: null });
    expect(old.disqualifiedAt).not.toBeNull();
    expect((await db.giveawayEntry.findUniqueOrThrow({ where: { id: r.newWinnerEntryId } })).winnerRank).toBe(2);
    const winners = await db.giveawayEntry.findMany({ where: { giveawayId: g.id, wonAt: { not: null } } });
    expect(winners.map((w) => w.winnerRank).sort()).toEqual([1, 2, 3]);
    expect(winners.some((w) => w.userId === users[5].id)).toBe(false);
    expect(await db.auditLog.count({ where: { action: "giveaway.redraw_one", subjectId: g.id } })).toBe(1);

    // One eligible non-winner is left (6 entrants − 1 disqualified − 1 replaced − 3 winners); after it, none.
    const w3 = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, winnerRank: 3 } });
    await redrawOne(ADMIN, g.id, w3.id, R);
    const w1 = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, winnerRank: 1 } });
    await rejects(redrawOne(ADMIN, g.id, w1.id, R), 409, "no_candidates");
    // The failed replacement rolled back: rank 1 is still the same winner and not disqualified.
    expect(await db.giveawayEntry.findUniqueOrThrow({ where: { id: w1.id } })).toMatchObject({ winnerRank: 1, disqualifiedAt: null });
  });

  it("marks delivery, refuses contact data in notes, and blocks replacing a delivered winner", async () => {
    const w1 = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, winnerRank: 1 } });
    await rejects(markDelivered(ADMIN, w1.id, "sent to https://steamcommunity.com/tradeoffer/new/?partner=1&token=AbCd_-12"), 400, "validation");
    await rejects(markDelivered(ADMIN, w1.id, "mailed player@example.test"), 400, "validation");
    const d = await markDelivered(ADMIN, w1.id, "Trade offer accepted");
    expect(d.deliveredAt).not.toBeNull();
    expect(d.deliveryNote).toBe("Trade offer accepted");
    await rejects(redrawOne(ADMIN, g.id, w1.id, R), 409, "delivered");
    const loser = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: g.id, wonAt: null } });
    await rejects(markDelivered(ADMIN, loser.id, ""), 409, "not_winner");
  });

  it("reveals and exports contact details only through audited actions that never log them", async () => {
    const e = await db.giveawayEntry.findFirstOrThrow({ where: { userId: users[0].id } });
    const c = await revealContact(ADMIN, e.id, "Contacting the winner");
    expect(c).toEqual({ email: emailOf(50), tradeUrl: tradeUrl(users[0].steamId), marketingOptIn: false });
    expect(await db.auditLog.count({ where: { action: "giveaway.entry.reveal_contact", subjectId: e.id } })).toBe(1);
    const rows = await exportEntries(ADMIN, g.id, { state: "winners" }, "Sending prizes");
    expect(rows).toHaveLength(3);
    expect(String(rows[0].email)).toContain("@example.test");
    expect(String(rows[0].trade_link)).toContain("tradeoffer");
    const all = JSON.stringify(await db.auditLog.findMany({ where: { OR: [{ subjectId: g.id }, { subjectType: "GiveawayEntry" }], action: { startsWith: "giveaway." } } }));
    expect(all).toContain("giveaway.export_csv");
    expect(all).not.toContain("example.test");
    expect(all).not.toContain("tradeoffer");
  });

  it("locks structural settings after the draw but still allows text corrections, with an audit trail", async () => {
    await rejects(updateGiveaway(ADMIN, g.id, { winnersCount: 5 }, R), 409, "drawn");
    await rejects(updateGiveaway(ADMIN, g.id, { status: "LIVE" }, R), 409, "drawn");
    await rejects(updateGiveaway(ADMIN, g.id, {}, R), 400, "validation");
    const after = await updateGiveaway(ADMIN, g.id, { prizeText: "Corrected prize text" }, R);
    expect(after.prizeText).toBe("Corrected prize text");
    expect(after.status).toBe("DRAWN");
    expect(await db.auditLog.count({ where: { action: "giveaway.update", subjectId: g.id } })).toBe(1);
  });

  it("reports honest statistics and filters the entry list", async () => {
    const s = await giveawayStats(g.id);
    expect(s.entries).toBe(6);
    expect(s.withBonus).toBe(1);
    expect(s.winners).toBe(3);
    expect(s.delivered).toBe(1);
    expect(s.disqualified).toBe(3); // 55 plus the two replaced winners
    expect(s.totalTickets).toBe(s.entries - s.disqualified + (await db.giveawayEntry.aggregate({ where: { giveawayId: g.id, disqualifiedAt: null }, _sum: { bonusTickets: true } }))._sum.bonusTickets!);
    expect((await listEntries(g.id, { state: "winners" }, { skip: 0, take: 50 })).rows.map((r) => r.winnerRank)).toEqual([1, 2, 3]);
    expect((await listEntries(g.id, { state: "disqualified" }, { skip: 0, take: 50 })).total).toBe(3);
    expect((await listEntries(g.id, { bonus: "yes" }, { skip: 0, take: 50 })).total).toBe(1);
    expect((await listEntries(g.id, { q: users[2].steamId }, { skip: 0, take: 50 })).rows.map((r) => r.userId)).toEqual([users[2].id]);
    expect((await listEntries(g.id, { q: "p53" }, { skip: 0, take: 50 })).rows.map((r) => r.userId)).toEqual([users[3].id]);
    expect((await listEntries(g.id, { today: true }, { skip: 0, take: 2 })).rows).toHaveLength(2);
  });

  it("validates the settings editor before entries exist", async () => {
    const fresh = await mkGiveaway({ status: "DRAFT" });
    await rejects(updateGiveaway(ADMIN, fresh.id, { endsAt: new Date(Date.now() - 86400_000).toISOString() }, R), 400, "validation");
    const live = await updateGiveaway(ADMIN, fresh.id, { status: "LIVE", winnersCount: 7, bonusNameTag: "CS2Police", bonusTickets: 2 }, R);
    expect(live).toMatchObject({ status: "LIVE", winnersCount: 7, bonusNameTag: "CS2Police", bonusTickets: 2 });
    await db.giveaway.delete({ where: { id: fresh.id } });
  });

  it("erases contact details 90 days after the end, keeping only opted-in emails", async () => {
    const old = await mkGiveaway({ status: "CLOSED", startsAt: new Date(Date.now() - 200 * 86400_000), endsAt: new Date(Date.now() - 91 * 86400_000) });
    const [a, b] = [await mkUser(60), await mkUser(61)];
    const enc = await db.giveawayEntry.findFirstOrThrow({ where: { userId: users[0].id } });
    await db.giveawayEntry.create({ data: { giveawayId: old.id, userId: a.id, emailEnc: enc.emailEnc, tradeUrlEnc: enc.tradeUrlEnc, personaAtEntry: "a", ipHash: "h", marketingOptIn: false } });
    await db.giveawayEntry.create({ data: { giveawayId: old.id, userId: b.id, emailEnc: enc.emailEnc, tradeUrlEnc: enc.tradeUrlEnc, personaAtEntry: "b", ipHash: "h", marketingOptIn: true } });
    expect(await purgeGiveawayContactData()).toEqual({ tradeLinks: 2, emails: 1 });
    const ea = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: old.id, userId: a.id } });
    const eb = await db.giveawayEntry.findFirstOrThrow({ where: { giveawayId: old.id, userId: b.id } });
    expect(ea).toMatchObject({ emailEnc: "", tradeUrlEnc: "", ipHash: null });
    expect(eb.tradeUrlEnc).toBe("");
    expect(eb.emailEnc).not.toBe("");
    expect(viewOwnEntry(ea)).toMatchObject({ email: null, tradeUrl: null });
    // The recent giveaway is untouched, and a second run is a no-op.
    expect((await db.giveawayEntry.findUniqueOrThrow({ where: { id: enc.id } })).tradeUrlEnc).toBe(enc.tradeUrlEnc);
    expect(await purgeGiveawayContactData()).toEqual({ tradeLinks: 0, emails: 0 });
  });
});

describe("optional giveaway trade links", () => {
  beforeEach(wipe);
  it("accepts omitted and blank links, preserves a link on email-only edits and checks ownership", async () => {
    await mkGiveaway();
    const u = await mkUser(71);
    const { entry } = await enter(u,71,{ tradeUrl: undefined });
    expect(viewOwnEntry(entry).tradeUrl).toBeNull();
    expect((await enter(await mkUser(72),72,{ tradeUrl:"  " })).created).toBe(true);
    await rejects(claimPrize(u,tradeUrl(u.steamId)),409,"not_claimable");
    await updateEntry(u,{ email:emailOf(71), tradeUrl:tradeUrl(u.steamId) });
    expect(viewOwnEntry(await updateEntry(u,{email:emailOf(71)})).tradeUrl).toBe(tradeUrl(u.steamId));
    expect((await updateEntry(u,{email:emailOf(71),tradeUrl:""})).tradeUrlEnc).toBe("");
  });

  it("emails a winner who already provided a link without imposing a reply deadline", async () => {
    const g = await mkGiveaway({ winnersCount: 1 });
    const u = await mkUser(79);
    const { entry } = await enter(u, 79);
    await closeGiveaway(ADMIN, g.id, R);
    await drawWinners(ADMIN, g.id, R);
    vi.mocked(sendWinnerNotice).mockResolvedValueOnce(true);
    await notifyWinner(ADMIN, entry.id, false);
    expect(sendWinnerNotice).toHaveBeenCalledWith(emailOf(79), entry.id, expect.any(Date), true);
    const e = await db.giveawayEntry.findUniqueOrThrow({ where: { id: entry.id } });
    expect(e.winnerNotifiedAt).toBeInstanceOf(Date);
    expect(claimDeadline(e)).toBeNull();
    await markDelivered(ADMIN, entry.id, "Sent");
  });

  it("does not start a deadline until notification, allows one matching link after closing, and protects against stale redraws", async () => {
    const g = await mkGiveaway({winnersCount:1});
    const u = await mkUser(73);
    const {entry} = await enter(u,73,{tradeUrl:""});
    await closeGiveaway(ADMIN,g.id,R);
    await drawWinners(ADMIN,g.id,R);
    expect(viewOwnEntry(await db.giveawayEntry.findUniqueOrThrow({where:{id:entry.id}}))).toMatchObject({won:false, winnerRank:null, canClaim:false});
    await rejects(claimPrize(u,tradeUrl(u.steamId)),409,"not_claimable");
    await rejects(markDelivered(ADMIN,entry.id,""),409,"missing_link");
    await rejects(redrawOne(ADMIN,g.id,entry.id,R),409,"claim_pending");
    await rejects(notifyWinner({...ADMIN,role:"USER"},entry.id,true),403,"forbidden");
    await rejects(notifyWinner(ADMIN,entry.id,false),503,"notice_failed");
    const reload = () => db.giveawayEntry.findUniqueOrThrow({where:{id:entry.id}});
    expect(claimDeadline(await reload())).toBeNull();
    await notifyWinner(ADMIN,entry.id,true);
    const notified = await reload();
    expect(claimDeadline(notified)!.getTime()-notified.winnerNotifiedAt!.getTime()).toBe(86400000);
    await rejects(notifyWinner(ADMIN,entry.id,true),409,"notice_unavailable");
    await rejects(redrawOne(ADMIN,g.id,entry.id,R),409,"claim_pending");
    await rejects(claimPrize(u,tradeUrl(SID(74))),400,"trade_url_mismatch");
    const attempts = await Promise.allSettled([claimPrize(u,tradeUrl(u.steamId)),claimPrize(u,tradeUrl(u.steamId))]);
    expect(attempts.filter(x=>x.status==="fulfilled")).toHaveLength(1);
    expect(viewOwnEntry(await reload())).toMatchObject({tradeUrl:tradeUrl(u.steamId),claimBy:null,canClaim:false});
    await rejects(redrawOne(ADMIN,g.id,entry.id,R,true),409,"claim_changed");
    await markDelivered(ADMIN,entry.id,"Sent");
    expect(await auditText(entry.id)).not.toContain("token=");
  });

  it("enforces the reply deadline and accepts a verified timely email processed later", async () => {
    const g=await mkGiveaway({winnersCount:1});
    const u=await mkUser(75);
    const {entry}=await enter(u,75,{tradeUrl:""});
    await closeGiveaway(ADMIN,g.id,R);
    await drawWinners(ADMIN,g.id,R);
    const start=Date.now()-25*3600000;
    await db.giveawayEntry.update({where:{id:entry.id},data:{winnerNotifiedAt:new Date(start)}});
    const url=tradeUrl(u.steamId);
    await rejects(claimPrize(u,url),409,"claim_expired");
    await rejects(recordWinnerReply(ADMIN,entry.id,url,new Date(start+86400000)),409,"claim_expired");
    await rejects(recordWinnerReply(ADMIN,entry.id,tradeUrl(SID(76)),new Date(start+1000)),400,"trade_url_mismatch");
    await recordWinnerReply(ADMIN,entry.id,url,new Date(start+86399999));
    expect((await revealContact(ADMIN,entry.id,R)).tradeUrl).toBe(url);
    expect(await auditText(entry.id)).not.toContain("tradeoffer");
  });

  it("gives a replacement their own window", async () => {
    const g=await mkGiveaway({winnersCount:1});
    for (const n of [77,78]) await enter(await mkUser(n),n,{tradeUrl:""});
    await closeGiveaway(ADMIN,g.id,R);
    await drawWinners(ADMIN,g.id,R);
    const old=await db.giveawayEntry.findFirstOrThrow({where:{giveawayId:g.id,winnerRank:1}});
    await db.giveawayEntry.update({where:{id:old.id},data:{winnerNotifiedAt:new Date(Date.now()-86400010)}});
    const r=await redrawOne(ADMIN,g.id,old.id,R,true);
    expect(await db.giveawayEntry.findUniqueOrThrow({where:{id:r.newWinnerEntryId}})).toMatchObject({winnerRank:1,winnerNotifiedAt:null});
  });
});

describe("daily giveaway tickets and rollover", () => {
  beforeEach(wipe);
  it("counts once per UTC date even on simultaneous clicks and includes the total in a private draw", async () => {
    const g = await mkGiveaway({ winnersCount:1 });
    const u = await mkUser(91);
    const {entry} = await enter(u,91);
    await Promise.all([claimDailyTicket(u), claimDailyTicket(u)]);
    expect((await giveawayStats(g.id)).totalTickets).toBe(2);
    await db.giveawayEntry.update({where:{id:entry.id}, data:{dailyClaimedAt:new Date(Date.now()-86400000)}});
    expect((await claimDailyTicket(u)).dailyTickets).toBe(2);
    await closeGiveaway(ADMIN,g.id,R);
    await rejects(claimDailyTicket(u),409,"closed");
    vi.mocked(sendWinnerNotice).mockClear();
    expect((await drawWinners(ADMIN,g.id,R)).totalTickets).toBe(3);
    expect(sendWinnerNotice).not.toHaveBeenCalled();
  });
  it("accepts only the notified winner's prior prize after the next draw opens", async () => {
    const g = await mkGiveaway({winnersCount:1});
    const u = await mkUser(92);
    const {entry} = await enter(u,92,{tradeUrl:""});
    await closeGiveaway(ADMIN,g.id,R);
    await drawWinners(ADMIN,g.id,R);
    await notifyWinner(ADMIN,entry.id,true);
    await mkGiveaway();
    await rejects(claimPrize(await mkUser(93),tradeUrl(u.steamId),entry.id),404);
    expect((await claimPrize(u,tradeUrl(u.steamId),entry.id)).id).toBe(entry.id);
  });
});

describe("giveaway mail", () => {
  beforeEach(wipe);
  it("queues one follow-up, deduplicates addresses, honors opt-outs and scopes links", async () => {
    vi.useFakeTimers({toFake:["Date"]});
    vi.stubEnv("RESEND_API_KEY","test-only");
    const send = vi.spyOn(usage,"providerFetch").mockImplementation(async () => Response.json({id:"receipt"}));
    const enabled = vi.spyOn(settings,"flag").mockResolvedValue(true);
    try {
      vi.setSystemTime(new Date("2026-12-27T12:00:00Z"));
      const source = await mkGiveaway({slug:"christmas-gloves",endsAt:new Date("2026-12-31T23:59:00Z")});
      const a = await mkUser(94);
      await enter(a,94,{marketingOptIn:true});
      await enter(await mkUser(95),95,{marketingOptIn:true,email:emailOf(94)});
      await enter(await mkUser(96),96);
      await db.giveawayEntry.updateMany({where:{giveawayId:source.id},data:{createdAt:new Date("2026-12-27T11:50:00Z")}});
      await runGiveawayCampaign();
      await runGiveawayCampaign();
      expect(await db.giveaway.count()).toBe(2);
      const next = await db.giveaway.findUniqueOrThrow({where:{slug:"january-2027-knife-gloves"}});
      expect(next.startsAt).toEqual(source.endsAt);
      expect(next.winnersCount).toEqual(2);
      expect((await publicGiveaway())?.id).toBe(source.id);
      const mails = await db.giveawayMail.findMany();
      expect(mails).toHaveLength(1);
      expect(send).toHaveBeenCalledTimes(1);
      expect(mails[0].sentAt).toBeInstanceOf(Date);
      const mail = JSON.parse(String(send.mock.calls[0][2]?.body));
      expect(mail.html).toContain("Claim today’s ticket");
      expect(mail.headers["List-Unsubscribe"]).toContain("/api/giveaway/mail/stop");
      expect(mail.text).toContain("/api/giveaway/mail/go");
      const token = campaignToken(mails[0].id,"stop");
      expect(checkCampaignToken(token,"go")).toBeNull();
      expect(checkCampaignToken(token,"stop")).toBe(mails[0].id);
      expect(campaignCopy(false,source.endsAt,new Date()).subject).toContain("5 days");
      await stopGiveawayMail(mails[0].id);
      expect((await db.giveawayEntry.findUniqueOrThrow({where:{id:mails[0].entryId}})).marketingOptIn).toBe(false);
      vi.setSystemTime(new Date("2026-12-27T23:12:00Z"));
      const late = await mkUser(97);
      await enter(late,97,{marketingOptIn:true});
      await db.giveawayEntry.updateMany({where:{userId:late.id},data:{createdAt:new Date("2026-12-27T23:05:00Z")}});
      await runGiveawayCampaign();
      await runGiveawayCampaign();
      expect(send).toHaveBeenCalledTimes(2);
      const extra = JSON.parse(String(send.mock.calls[1][2]?.body));
      expect(extra.to).toEqual([emailOf(97)]);
      expect(extra.text).toContain("once per day");
      expect(extra.subject).toContain("5 days");
      const lateMail = await db.giveawayMail.findFirstOrThrow({where:{entry:{userId:late.id}}});
      await stopGiveawayMail(lateMail.id);
      // One new consent after the reminder, before the invitation snapshot.
      await db.giveawayEntry.updateMany({where:{giveawayId:source.id, userId:(await db.user.findUniqueOrThrow({where:{steamId:SID(96)}})).id},data:{marketingOptIn:true}});
      vi.setSystemTime(source.endsAt);
      expect((await publicGiveaway())?.id).toBe(next.id);
      await runGiveawayCampaign();
      await runGiveawayCampaign();
      expect(send).toHaveBeenCalledTimes(3);
      const invitation = JSON.parse(String(send.mock.calls[2][2]?.body));
      expect(invitation.to).toEqual([emailOf(96)]);
      expect(invitation.html).toContain("Enter the new giveaway");
    } finally {
      send.mockRestore();
      enabled.mockRestore();
      vi.unstubAllEnvs();
      vi.useRealTimers();
    }
  });
});

describe("recurring giveaways", () => {
  beforeEach(wipe);
  it("keeps January tickets separate, preserves edits and never enters a successor from an expired form", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
      const [first, second, final] = monthDraws(new Date());
      const old = await mkGiveaway({slug:JANUARY_FINAL, startsAt:final.startsAt, endsAt:final.endsAt, winnersCount:2, prizeText:SERIES_PRIZES});
      const u = await mkUser(101);
      const saved = await enter(u,101);
      await Promise.all([runGiveawayCampaign(), runGiveawayCampaign()]);
      expect(await db.giveaway.count()).toBe(6);
      expect(await db.giveaway.count({where:{winnersCount:2,prizeText:SERIES_PRIZES}})).toBe(6);
      expect((await publicGiveaway())?.slug).toBe(first.slug);
      expect(await publicGiveaway(second.slug)).toBeNull();
      expect((await publicGiveaway(old.slug))?.endsAt).toBe(final.endsAt.toISOString());
      const fast = await enter(u,101);
      expect(fast.entry.giveawayId).not.toBe(old.id);
      expect((await claimDailyTicket(u,old.slug)).id).toBe(saved.entry.id);
      expect((await claimDailyTicket(u,first.slug)).id).toBe(fast.entry.id);
      await withdrawEntry(u,first.slug);
      expect(await db.giveawayEntry.count({where:{userId:u.id}})).toBe(1);
      expect((await claimDailyTicket(u,old.slug)).dailyTickets).toBe(1);
      vi.setSystemTime(second.startsAt);
      expect((await publicGiveaway())?.slug).toBe(second.slug);
      await rejects(enterGiveaway(u,ENTRY_SCHEMA.parse({email:emailOf(101),acceptRules:true,confirmEligible:true}),"test",first.slug),409);
      await db.giveaway.update({where:{slug:second.slug},data:{status:"CLOSED"}});
      await runGiveawayCampaign();
      expect((await publicGiveaway())?.id).toBe(old.id);
      expect((await publicGiveaway(second.slug))?.status).toBe("CLOSED");
      vi.setSystemTime(new Date("2027-02-01T00:00:00Z"));
      await runGiveawayCampaign();
      expect((await publicGiveaway())?.slug).toBe("knife-gloves-2027-02-1");
      expect(await db.giveaway.count()).toBe(9);
      expect(await db.giveawayEntry.count({where:{userId:u.id}})).toBe(1);
    } finally { vi.useRealTimers(); }
  });
  it("sends one opt-in invitation per new round and leaves winners to staff", async () => {
    vi.useFakeTimers({toFake:["Date"]});
    vi.stubEnv("RESEND_API_KEY","test-only");
    const send = vi.spyOn(usage,"providerFetch").mockImplementation(async () => Response.json({id:"receipt"}));
    const enabled = vi.spyOn(settings,"flag").mockResolvedValue(true);
    try {
      vi.setSystemTime(new Date("2027-01-07T00:00:00Z"));
      await mkGiveaway({slug:JANUARY_FINAL, endsAt:new Date("2027-01-31T23:59:00Z")});
      await runGiveawayCampaign();
      await enter(await mkUser(105),105,{marketingOptIn:true});
      await enter(await mkUser(106),106);
      await db.giveawayEntry.updateMany({data:{createdAt:new Date()}});
      vi.setSystemTime(new Date("2027-01-11T00:00:00Z"));
      await runGiveawayCampaign();
      await runGiveawayCampaign();
      expect(send).toHaveBeenCalledTimes(1);
      const row=await db.giveawayMail.findFirstOrThrow();
      expect(row.campaign).toBe("invite-knife-gloves-2027-01-2");
      expect(row.sentAt).toBeInstanceOf(Date);
      expect(await db.giveaway.count({where:{status:"DRAWN"}})).toBe(0);
      expect(await db.giveawayEntry.count({where:{winnerNotifiedAt:{not:null}}})).toBe(0);
    } finally { send.mockRestore(); enabled.mockRestore(); vi.unstubAllEnvs(); vi.useRealTimers(); }
  });
});
