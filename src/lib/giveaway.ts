import { selectGiveaway } from "./giveaway-selection";
import { sendWinnerNotice } from "./email";
import { giveawayMilestone } from "./giveaway-milestone";
import { getSetting } from "./settings";
import { randomInt } from "node:crypto";
import type { Giveaway, GiveawayEntry, GiveawayStatus, Prisma, Role, User } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { audit } from "./audit";
import { decrypt, encrypt } from "./crypto";
import { rateLimit } from "./ratelimit";
import { can, type Permission } from "./rbac";
import { HttpError } from "./session";
import { fetchSummaries } from "./steam/api";
import { isSteamId64, steamId64ToAccountId } from "./steam/ids";

/**
 * Prize giveaway: entries, bonus tickets, weighted draw and the staff actions around it.
 *
 * Privacy rules enforced here:
 *  - email and trade link are stored encrypted and are returned only to the entrant (own entry) or to staff
 *    through the explicit, audited `revealContact` / `exportEntries` functions;
 *  - audit records carry ids and counts only, never an email address or a trade link;
 *  - the public view is giveaway info, the real entry count and no winner identities.
 */

export const GIVEAWAY_STATUSES: GiveawayStatus[] = ["DRAFT", "LIVE", "CLOSED", "DRAWN"];
/** Contact details are erased this many days after the giveaway ends (see /giveaway/rules). */
export const CONTACT_RETENTION_DAYS = 90;
export const WINNER_RESPONSE_DAYS = 7;

export const DEFAULT_GIVEAWAY = {
  slug: "christmas-gloves",
  title: "Christmas Giveaway: win 5 knives + 5 pairs of gloves",
  prizeText: "5 CS2 knives and 5 pairs of CS2 gloves: 10 prizes, one per winner. The first 5 winners drawn each receive a knife and the next 5 each receive a pair of gloves. The exact items are chosen by CS2Police and announced together with the winners.",
  winnersCount: 10,
  endsAt: "2026-12-31T23:59:00Z",
} as const;

/* ───────────────────────────── Pure helpers ───────────────────────────── */

const TRADE_URL_RE = /^https:\/\/steamcommunity\.com\/tradeoffer\/new\/\?partner=(\d{1,10})&token=([A-Za-z0-9_-]{8})$/;

/**
 * Strict trade-link check. The link is only ever parsed as text (never fetched) and its `partner` number must be
 * the signed-in account's own 32-bit account id, so nobody can enter with someone else's link.
 * Returns the normalised link or throws a 400.
 */
export function parseTradeUrl(raw: string, steamId: string): string {
  const s = (raw ?? "").trim().replace(/&amp;/g, "&");
  const m = TRADE_URL_RE.exec(s);
  if (!m) throw new HttpError(400, "That is not a Steam trade link. It looks like https://steamcommunity.com/tradeoffer/new/?partner=123456789&token=AbCdEfGh", "bad_trade_url");
  if (!isSteamId64(steamId)) throw new HttpError(403, "Only accounts signed in with Steam can enter.", "steam_required");
  if (Number(m[1]) !== steamId64ToAccountId(steamId)) throw new HttpError(400, "This trade link belongs to a different Steam account. Use the trade link of the account you are signed in with.", "trade_url_mismatch");
  return `https://steamcommunity.com/tradeoffer/new/?partner=${Number(m[1])}&token=${m[2]}`;
}

export function hasBonusTag(persona: string | null | undefined, tag: string): boolean {
  const t = tag.trim().toLowerCase();
  return !!t && (persona ?? "").toLowerCase().includes(t);
}

export function ticketsOf(e: { bonusTickets: number; dailyTickets?: number }): number {
  return 1 + Math.max(0, e.bonusTickets) + Math.max(0, e.dailyTickets ?? 0);
}

/** Open for entries: status LIVE and inside the entry period. */
export function isOpen(g: Pick<Giveaway, "status" | "startsAt" | "endsAt">, now = new Date()): boolean {
  return g.status === "LIVE" && g.startsAt <= now && now < g.endsAt;
}

/**
 * Weighted random selection WITHOUT replacement. Each item's chance in every pick is weight / remaining total.
 * `rand(n)` must return a uniform integer in [0, n); the default is the CSPRNG `crypto.randomInt`.
 */
export function weightedDraw<T>(pool: { item: T; weight: number }[], count: number, rand: (maxExclusive: number) => number = randomInt): T[] {
  const left = pool.filter((p) => Number.isInteger(p.weight) && p.weight > 0).map((p) => ({ ...p }));
  const out: T[] = [];
  let total = left.reduce((s, p) => s + p.weight, 0);
  while (out.length < count && left.length > 0) {
    let r = rand(total);
    let i = 0;
    while (r >= left[i].weight) { r -= left[i].weight; i++; }
    const [picked] = left.splice(i, 1);
    total -= picked.weight;
    out.push(picked.item);
  }
  return out;
}

/* ───────────────────────────── Public reads ───────────────────────────── */

/** Creates the launch giveaway once, when the table is empty. Everything in it is editable in the admin panel. */
export async function ensureDefaultGiveaway(): Promise<Giveaway> {
  const existing = await db.giveaway.findFirst({ orderBy: { createdAt: "desc" } });
  if (existing) return existing;
  try {
    return await db.giveaway.create({ data: { ...DEFAULT_GIVEAWAY, milestoneStartEntries: 0, status: "LIVE", startsAt: new Date(), endsAt: new Date(DEFAULT_GIVEAWAY.endsAt) } });
  } catch {
    // Two requests raced on the unique slug: the other one created it.
    return db.giveaway.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
  }
}

export async function currentGiveaway(slug?: string): Promise<Giveaway | null> {
  await ensureDefaultGiveaway();
  return selectGiveaway(slug);
}

export type PublicWinner = { rank: number; name: string; avatar: string | null };
export type PublicGiveaway = {
  id: string; slug: string; title: string; prizeText: string; winnersCount: number;
  startsAt: string; endsAt: string; status: GiveawayStatus; open: boolean;
  bonusNameTag: string; bonusTickets: number; rulesExtra: string | null; drawnAt: string | null;
  /** Real number of entries that are not disqualified. */
  entryCount: number;
  participationMilestone: number;
  winners: PublicWinner[];
};

/** Everything the public may see. No contact details, no SteamIDs. */
export async function publicGiveaway(slug?: string): Promise<PublicGiveaway | null> {
  const g = await currentGiveaway(slug);
  if (!g) return null;
  const [entryCount, social] = await Promise.all([
    db.giveawayEntry.count({ where: { giveawayId: g.id, disqualifiedAt: null } }),
    g.milestoneStartEntries === null ? 0 : getSetting("giveaway.social_joined"),
  ]);
  const winners: PublicWinner[] = [];
  return {
    id: g.id, slug: g.slug, title: g.title, prizeText: g.prizeText, winnersCount: g.winnersCount,
    startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString(), status: g.status, open: isOpen(g),
    bonusNameTag: g.bonusNameTag, bonusTickets: g.bonusTickets, rulesExtra: g.rulesExtra, drawnAt: g.drawnAt?.toISOString() ?? null,
    entryCount, participationMilestone: giveawayMilestone(entryCount, g.milestoneStartEntries, social), winners,
  };
}

/** The giveaway for promotion slots (announcement bar, homepage): only while it is open for entries. Never throws. */
export async function liveGiveawayForPromo(): Promise<Pick<PublicGiveaway, "id" | "slug" | "title" | "prizeText" | "winnersCount" | "startsAt" | "endsAt" | "bonusNameTag" | "bonusTickets"> | null> {
  try {
    const g = await currentGiveaway();
    if (!g || !isOpen(g)) return null;
    return { id: g.id, slug: g.slug, title: g.title, prizeText: g.prizeText, winnersCount: g.winnersCount, startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString(), bonusNameTag: g.bonusNameTag, bonusTickets: g.bonusTickets };
  } catch {
    return null;
  }
}

/* ───────────────────────────── Entrant actions ───────────────────────────── */

export const ENTRY_SCHEMA = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email address."),
  tradeUrl: z.string().trim().max(200).optional(),
  acceptRules: z.literal(true, { message: "You must accept the official rules." }),
  confirmEligible: z.literal(true, { message: "You must confirm that you are old enough and that entering is lawful where you live." }),
  marketingOptIn: z.boolean().optional().default(false),
}).strict();
export type EntryInput = z.infer<typeof ENTRY_SCHEMA>;

export const ENTRY_UPDATE_SCHEMA = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email address."),
  tradeUrl: z.string().trim().max(200).optional(),
  marketingOptIn: z.boolean().optional(),
}).strict();
export type EntryUpdateInput = z.infer<typeof ENTRY_UPDATE_SCHEMA>;

export type OwnEntryView = {
  dailyTickets: number; claimedToday: boolean;
  tickets: number; bonusTickets: number; bonusCheckedAt: string | null; personaChecked: string;
  email: string | null; tradeUrl: string | null; marketingOptIn: boolean; createdAt: string;
  claimBy: string | null; canClaim: boolean;
  disqualified: boolean; won: boolean; winnerRank: number | null;
};

function open(enc: string): string | null {
  if (!enc) return null; // erased by the retention rule
  try { return decrypt(enc); } catch { return null; }
}

export function viewOwnEntry(e: GiveawayEntry): OwnEntryView {
  return {
    dailyTickets: e.dailyTickets, claimedToday: !!e.dailyClaimedAt && e.dailyClaimedAt >= startOfUtcDay(),
    tickets: ticketsOf(e), bonusTickets: e.bonusTickets, bonusCheckedAt: e.bonusCheckedAt?.toISOString() ?? null, personaChecked: e.personaAtEntry,
    email: open(e.emailEnc), tradeUrl: open(e.tradeUrlEnc), marketingOptIn: e.marketingOptIn, createdAt: e.createdAt.toISOString(),
    canClaim: !!e.winnerNotifiedAt && !!e.wonAt && !e.disqualifiedAt && !e.deliveredAt && !e.tradeUrlEnc && !!e.emailEnc,
    claimBy: claimDeadline(e)?.toISOString() ?? null,
    disqualified: !!e.disqualifiedAt, won: !!e.winnerNotifiedAt && !!e.wonAt && !e.disqualifiedAt, winnerRank: e.winnerNotifiedAt && e.wonAt && !e.disqualifiedAt ? e.winnerRank : null,
  };
}

/** Why this account cannot enter, or null when it can. */
export function ineligibleReason(user: Pick<User, "steamId" | "state" | "restrictReporting" | "role">): { status: number; message: string; code: string } | null {
  if (!isSteamId64(user.steamId)) return { status: 403, message: "Only accounts signed in with Steam can enter.", code: "steam_required" };
  if (user.state !== "ACTIVE") return { status: 403, message: "This account cannot enter the giveaway.", code: "suspended" };
  if (user.restrictReporting) return { status: 403, message: "This account is restricted and cannot enter the giveaway. Contact support to appeal.", code: "restricted" };
  if (user.role !== "USER") return { status: 403, message: "CS2Police staff cannot enter the giveaway.", code: "staff" };
  return null;
}

async function openGiveawayOrThrow(slug?: string): Promise<Giveaway> {
  const g = await currentGiveaway(slug);
  if (!g) throw new HttpError(404, "There is no giveaway right now.", "no_giveaway");
  if (!isOpen(g)) throw new HttpError(409, g.status === "LIVE" && g.startsAt > new Date() ? "Entries have not opened yet." : "Entries are closed.", "closed");
  return g;
}

/** Live Steam display name. Returns null when Steam cannot be reached (never guesses). */
async function livePersona(steamId: string): Promise<string | null> {
  try {
    const [s] = await fetchSummaries([steamId]);
    return s?.personaName ?? null;
  } catch {
    return null;
  }
}

export async function ownEntry(user: Pick<User, "id">, slug?: string): Promise<{ giveaway: Giveaway; entry: GiveawayEntry | null } | null> {
  const g = await currentGiveaway(slug);
  if (!g) return null;
  return { giveaway: g, entry: await db.giveawayEntry.findUnique({ where: { giveawayId_userId: { giveawayId: g.id, userId: user.id } } }) };
}

export async function enterGiveaway(user: User, input: EntryInput, ipHashed: string, slug?: string): Promise<{ entry: GiveawayEntry; created: boolean }> {
  const bad = ineligibleReason(user);
  if (bad) throw new HttpError(bad.status, bad.message, bad.code);
  const g = await openGiveawayOrThrow(slug);
  const tradeUrl = input.tradeUrl?.trim() ? parseTradeUrl(input.tradeUrl, user.steamId) : "";

  const existing = await db.giveawayEntry.findUnique({ where: { giveawayId_userId: { giveawayId: g.id, userId: user.id } } });
  if (existing) return { entry: existing, created: false };

  const [byUser, byIp] = await Promise.all([rateLimit(`gw:enter:u:${user.id}`, 5, 3600), rateLimit(`gw:enter:ip:${ipHashed}`, 10, 3600)]);
  if (!byUser.ok || !byIp.ok) throw new HttpError(429, "Too many attempts. Please try again in an hour.", "rate_limited");

  const persona = await livePersona(user.steamId);
  // The Steam request may span the rollover. Never apply this form to a successor.
  const fresh = await db.giveaway.findUnique({ where: { id: g.id } });
  if (!fresh || !isOpen(fresh)) throw new HttpError(409, "Entries are closed.", "closed");
  try {
    const entry = await db.giveawayEntry.create({
      data: {
        giveawayId: g.id, userId: user.id, emailEnc: encrypt(input.email), tradeUrlEnc: tradeUrl ? encrypt(tradeUrl) : "", marketingOptIn: input.marketingOptIn === true,
        bonusTickets: persona !== null && hasBonusTag(persona, g.bonusNameTag) ? g.bonusTickets : 0,
        bonusCheckedAt: persona !== null ? new Date() : null,
        personaAtEntry: (persona ?? user.personaName).slice(0, 64), ipHash: ipHashed,
      },
    });
    return { entry, created: true };
  } catch (e) {
    // Unique (giveawayId, userId): a double submit raced; return the entry that won.
    const again = await db.giveawayEntry.findUnique({ where: { giveawayId_userId: { giveawayId: g.id, userId: user.id } } });
    if (again) return { entry: again, created: false };
    throw e;
  }
}

async function ownEditableEntry(user: User, slug?: string): Promise<{ g: Giveaway; entry: GiveawayEntry }> {
  const g = await openGiveawayOrThrow(slug);
  const entry = await db.giveawayEntry.findUnique({ where: { giveawayId_userId: { giveawayId: g.id, userId: user.id } } });
  if (!entry) throw new HttpError(404, "You have not entered this giveaway.", "not_found");
  if (entry.disqualifiedAt) throw new HttpError(409, "This entry has been disqualified. Contact support if you think this is a mistake.", "disqualified");
  return { g, entry };
}

/** Compare and increment in one statement. Duplicate clicks return the same balance. */
export async function claimDailyTicket(user: User, slug?: string): Promise<GiveawayEntry> {
  const denied = ineligibleReason(user);
  if (denied) throw new HttpError(denied.status, denied.message, denied.code);
  const { entry, g } = await ownEditableEntry(user, slug);
  const now = new Date();
  const where = { id: entry.id, giveawayId: g.id, userId: user.id, disqualifiedAt: null, wonAt: null,
    giveaway: { status: "LIVE" as const, startsAt: { lte: now }, endsAt: { gt: now } } };
  await db.giveawayEntry.updateMany({
    where: { ...where, OR: [{ dailyClaimedAt: null }, { dailyClaimedAt: { lt: startOfUtcDay(now) } }] },
    data: { dailyClaimedAt: now, dailyTickets: { increment: 1 } },
  });
  const refreshed = await db.giveawayEntry.findFirst({ where });
  if (!refreshed) throw new HttpError(409, "Entry no longer available.", "entry_changed");
  return refreshed;
}

/** Email, trade link and the marketing choice can be changed until entries close. */
export async function updateEntry(user: User, input: EntryUpdateInput, slug?: string): Promise<GiveawayEntry> {
  const { entry } = await ownEditableEntry(user, slug);
  const tradeUrl = input.tradeUrl?.trim() ? parseTradeUrl(input.tradeUrl, user.steamId) : "";
  const rl = await rateLimit(`gw:update:u:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Please try again in an hour.", "rate_limited");
  const changed = await db.giveawayEntry.updateMany({
    where: { id: entry.id, wonAt: null, disqualifiedAt: null, giveaway: { status: "LIVE", endsAt: { gt: new Date() } } },
    data: { emailEnc: encrypt(input.email), tradeUrlEnc: input.tradeUrl === undefined ? undefined : tradeUrl ? encrypt(tradeUrl) : "",
      ...(input.marketingOptIn === undefined ? {} : { marketingOptIn: input.marketingOptIn }) },
  });
  if (!changed.count) throw new HttpError(409, "The entry is no longer editable.", "closed");
  return db.giveawayEntry.findUniqueOrThrow({ where: { id: entry.id } });
}

/** "Re-check my name": reads the live Steam display name and sets the bonus accordingly. */
export async function recheckBonus(user: User, slug?: string): Promise<GiveawayEntry> {
  const { g, entry } = await ownEditableEntry(user, slug);
  const rl = await rateLimit(`gw:recheck:u:${user.id}`, 3, 600);
  if (!rl.ok) throw new HttpError(429, "You can re-check your name three times every ten minutes. Steam can also take a minute to show a new name.", "rate_limited");
  let persona: string | null;
  try {
    persona = (await fetchSummaries([user.steamId]))[0]?.personaName ?? null;
  } catch {
    throw new HttpError(503, "Steam did not answer, so your name could not be checked. Your entry is unchanged. Try again in a few minutes.", "steam_unavailable");
  }
  if (persona === null) throw new HttpError(503, "Steam did not return your profile. Your entry is unchanged. Try again in a few minutes.", "steam_unavailable");
  return db.giveawayEntry.update({ where: { id: entry.id }, data: { bonusTickets: hasBonusTag(persona, g.bonusNameTag) ? g.bonusTickets : 0, bonusCheckedAt: new Date(), personaAtEntry: persona.slice(0, 64) } });
}

/** Withdraw: deletes the entry and its contact details. Winners and disqualified entries go through support. */
export async function withdrawEntry(user: Pick<User, "id">, slug?: string): Promise<void> {
  const g = await currentGiveaway(slug);
  const entry = g ? await db.giveawayEntry.findUnique({ where: { giveawayId_userId: { giveawayId: g.id, userId: user.id } } }) : null;
  if (!entry) throw new HttpError(404, "You have not entered this giveaway.", "not_found");
  if (entry.disqualifiedAt) throw new HttpError(409, "This entry has been disqualified and cannot be withdrawn here. Contact support.", "disqualified");
  if (entry.wonAt) throw new HttpError(409, "This entry won a prize. Contact support to decline it.", "winner");
  const removed = await db.giveawayEntry.deleteMany({ where: { id: entry.id, wonAt: null, disqualifiedAt: null } });
  if (!removed.count) throw new HttpError(409, "This entry changed. Please refresh.", "entry_changed");
}

/* ───────────────────────────── Staff actions ───────────────────────────── */

export type Actor = { id: string; role: Role; ipHash?: string | null };

function assertCan(actor: Actor, perm: Permission) {
  if (!can(actor.role, perm)) throw new HttpError(403, "You do not have permission for this action.", "forbidden");
}
function reasonOf(reason: string | undefined | null): string {
  const r = (reason ?? "").trim();
  if (r.length < 5) throw new HttpError(400, "A reason of at least 5 characters is required for this action.", "reason_required");
  return r.slice(0, 500);
}
const logAs = (actor: Actor) => ({ actorId: actor.id, actorRole: actor.role, ipHash: actor.ipHash ?? null });

export const CLAIM_HOURS = 24;
const claimWindowMs = CLAIM_HOURS * 3600_000;

export function claimDeadline(e: Pick<GiveawayEntry, "wonAt" | "winnerNotifiedAt" | "tradeUrlEnc" | "deliveredAt">) {
  return e.wonAt && e.winnerNotifiedAt && !e.tradeUrlEnc && !e.deliveredAt
    ? new Date(e.winnerNotifiedAt.getTime() + claimWindowMs) : null;
}

/** Start the clock only on successful dispatch or staff confirmation of an actual manual email. */
export async function notifyWinner(actor: Actor, id: string, manual: boolean) {
  assertCan(actor, "giveaway.manage");
  const e = await loadEntry(id);
  const email = open(e.emailEnc);
  if (!e.wonAt || e.disqualifiedAt || e.deliveredAt || !email || e.winnerNotifiedAt) {
    throw new HttpError(409, "Winner notification unavailable or already recorded.", "notice_unavailable");
  }
  if (!manual) {
    const sent = await sendWinnerNotice(email, e.id, e.wonAt, !!e.tradeUrlEnc);
    if (!sent) throw new HttpError(503, "Email was not confirmed. No clock started. Check the email provider before retrying or contacting the winner manually.", "notice_failed");
  }
  const now = new Date();
  await db.$transaction(async tx => {
    const result = await tx.giveawayEntry.updateMany({
      where: { id, wonAt: e.wonAt, disqualifiedAt: null, deliveredAt: null, winnerNotifiedAt: null },
      data: { winnerNotifiedAt: now },
    });
    if (!result.count) throw new HttpError(409, "This winner has changed or was already notified.", "notice_unavailable");
    await audit({ ...logAs(actor), action: "giveaway.winner.notified", subjectType: "GiveawayEntry", subjectId: id,
      after: { manual, notifiedAt: now.toISOString() } }, tx);
  });
}

/** One-time collection, even after the draw. Staff can record a verified email reply received before expiry. */
async function saveWinnerLink(e: GiveawayEntry, user: User, raw: string, received: Date, actor?: Actor) {
  const now = new Date();
  if (!e.wonAt || e.userId !== user.id || e.disqualifiedAt || e.deliveredAt || e.tradeUrlEnc || !e.emailEnc || ineligibleReason(user)) {
    throw new HttpError(409, "This entry is not awaiting a trade link.", "not_claimable");
  }
  if (actor && (!e.winnerNotifiedAt || received < e.winnerNotifiedAt || received > now || !Number.isFinite(received.getTime()))) {
    throw new HttpError(400, "Check the reply time against the winner email.", "reply_time");
  }
  const deadline = claimDeadline(e);
  if (deadline && received >= deadline) throw new HttpError(409, "The 24-hour claim window has ended.", "claim_expired");
  const link = parseTradeUrl(raw, user.steamId);
  return db.$transaction(async tx => {
    const result = await tx.giveawayEntry.updateMany({
      where: { id: e.id, userId: user.id, wonAt: e.wonAt, winnerNotifiedAt: e.winnerNotifiedAt,
        disqualifiedAt: null, deliveredAt: null, tradeUrlEnc: "", emailEnc: { not: "" }, giveaway: { status: "DRAWN" } },
      data: { tradeUrlEnc: encrypt(link) },
    });
    if (!result.count) throw new HttpError(409, "Entry changed. Refresh the page.", "claim_changed");
    if (actor) await audit({ ...logAs(actor), action: "giveaway.winner.reply", subjectType: "GiveawayEntry", subjectId: e.id,
      after: { receivedAt: received.toISOString() } }, tx);
    return tx.giveawayEntry.findUniqueOrThrow({ where: { id: e.id } });
  });
}

export async function claimPrize(user: User, tradeUrl: string, entryId?: string, slug?: string) {
  const received = new Date();
  const rl = await rateLimit(`gw:claim:u:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many attempts. Please try again later.", "rate_limited");
  const own = entryId ? { entry: await db.giveawayEntry.findFirst({ where: { id: entryId, userId: user.id } }) } : await ownEntry(user, slug);
  if (!own?.entry) throw new HttpError(404, "No giveaway entry found.", "not_found");
  if (!own.entry.winnerNotifiedAt) throw new HttpError(409, "No claim is open.", "not_claimable");
  return saveWinnerLink(own.entry, user, tradeUrl, received);
}

export async function recordWinnerReply(actor: Actor, id: string, tradeUrl: string, received: Date) {
  assertCan(actor, "giveaway.manage");
  const e = await loadEntry(id);
  const user = await db.user.findUniqueOrThrow({ where: { id: e.userId } });
  await saveWinnerLink(e, user, tradeUrl, received, actor);
}

async function loadGiveaway(id: string): Promise<Giveaway> {
  const g = await db.giveaway.findUnique({ where: { id } });
  if (!g) throw new HttpError(404, "Giveaway not found.", "not_found");
  return g;
}
async function loadEntry(id: string): Promise<GiveawayEntry> {
  const e = await db.giveawayEntry.findUnique({ where: { id } });
  if (!e) throw new HttpError(404, "Entry not found.", "not_found");
  return e;
}

export const SETTINGS_SCHEMA = z.object({
  title: z.string().trim().min(5).max(120).optional(),
  prizeText: z.string().trim().min(5).max(600).optional(),
  winnersCount: z.number().int().min(1).max(1000).optional(),
  startsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "must be a date").optional(),
  endsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "must be a date").optional(),
  status: z.enum(["DRAFT", "LIVE", "CLOSED"]).optional(),
  bonusNameTag: z.string().trim().min(3).max(32).optional(),
  bonusTickets: z.number().int().min(0).max(100).optional(),
  rulesExtra: z.string().trim().max(2000).nullable().optional(),
}).strict();
export type SettingsInput = z.infer<typeof SETTINGS_SCHEMA>;

const settingsOf = (g: Giveaway) => ({ title: g.title, prizeText: g.prizeText, winnersCount: g.winnersCount, startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString(), status: g.status, bonusNameTag: g.bonusNameTag, bonusTickets: g.bonusTickets, rulesExtra: g.rulesExtra });

/** Settings editor. A drawn giveaway is final: only its texts can still be corrected. */
export async function updateGiveaway(actor: Actor, id: string, input: SettingsInput, reason: string): Promise<Giveaway> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const g = await loadGiveaway(id);
  const data: Prisma.GiveawayUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.prizeText !== undefined) data.prizeText = input.prizeText;
  if (input.rulesExtra !== undefined) data.rulesExtra = input.rulesExtra || null;
  const structural = input.winnersCount !== undefined || input.startsAt !== undefined || input.endsAt !== undefined || input.status !== undefined || input.bonusNameTag !== undefined || input.bonusTickets !== undefined;
  if (structural) {
    if (g.status === "DRAWN") throw new HttpError(409, "Winners have been drawn. Only the title, prize text and extra rules can still be edited.", "drawn");
    if (input.winnersCount !== undefined) data.winnersCount = input.winnersCount;
    if (input.startsAt !== undefined) data.startsAt = new Date(input.startsAt);
    if (input.endsAt !== undefined) data.endsAt = new Date(input.endsAt);
    if (input.status !== undefined) data.status = input.status;
    if (input.bonusNameTag !== undefined) data.bonusNameTag = input.bonusNameTag;
    if (input.bonusTickets !== undefined) data.bonusTickets = input.bonusTickets;
    const starts = (data.startsAt as Date | undefined) ?? g.startsAt, ends = (data.endsAt as Date | undefined) ?? g.endsAt;
    if (ends <= starts) throw new HttpError(400, "The end date must be after the start date.", "validation");
  }
  if (Object.keys(data).length === 0) throw new HttpError(400, "Nothing to change.", "validation");
  return db.$transaction(async (tx) => {
    const after = await tx.giveaway.update({ where: { id }, data });
    // A changed bonus size applies to entries that currently hold the bonus, so tickets always match the published rule.
    if (input.bonusTickets !== undefined && input.bonusTickets !== g.bonusTickets) await tx.giveawayEntry.updateMany({ where: { giveawayId: id, bonusTickets: { gt: 0 } }, data: { bonusTickets: input.bonusTickets } });
    await audit({ ...logAs(actor), action: "giveaway.update", subjectType: "Giveaway", subjectId: id, before: settingsOf(g), after: settingsOf(after), reason: why }, tx);
    return after;
  });
}

export async function closeGiveaway(actor: Actor, id: string, reason: string): Promise<Giveaway> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const g = await loadGiveaway(id);
  if (g.status !== "LIVE") throw new HttpError(409, "Only a live giveaway can be closed.", "bad_status");
  return db.$transaction(async (tx) => {
    const after = await tx.giveaway.update({ where: { id }, data: { status: "CLOSED" } });
    const entries = await tx.giveawayEntry.count({ where: { giveawayId: id } });
    await audit({ ...logAs(actor), action: "giveaway.close", subjectType: "Giveaway", subjectId: id, before: { status: g.status }, after: { status: "CLOSED", entries }, reason: why }, tx);
    return after;
  });
}

type Tx = Prisma.TransactionClient;

/** Entries that may win: not disqualified, not already a winner, account still active and unrestricted. */
async function eligibleEntries(tx: Tx | typeof db, giveawayId: string): Promise<GiveawayEntry[]> {
  const rows = await tx.giveawayEntry.findMany({ where: { giveawayId, disqualifiedAt: null, wonAt: null }, orderBy: { createdAt: "asc" } });
  if (!rows.length) return [];
  const ok = new Set((await tx.user.findMany({ where: { id: { in: rows.map((r) => r.userId) }, state: "ACTIVE", restrictReporting: false }, select: { id: true } })).map((u) => u.id));
  return rows.filter((r) => ok.has(r.userId));
}

/**
 * Re-verifies the name bonus against live Steam display names for every non-disqualified entry that holds a bonus.
 * A failed name check removes only the name bonus. Steam calls are batched (100 ids).
 * If Steam cannot be reached, throws a 503 and changes nothing that matters to a draw (no draw happens).
 */
export async function reverifyBonuses(giveawayId: string): Promise<{ checked: number; removed: number }> {
  const g = await loadGiveaway(giveawayId);
  const entries = await db.giveawayEntry.findMany({ where: { giveawayId, disqualifiedAt: null, wonAt: null, bonusTickets: { gt: 0 } }, select: { id: true, userId: true } });
  if (!entries.length) return { checked: 0, removed: 0 };
  const users = await db.user.findMany({ where: { id: { in: entries.map((e) => e.userId) } }, select: { id: true, steamId: true } });
  const steamOf = new Map(users.map((u) => [u.id, u.steamId]));
  const names = new Map<string, string>();
  const ids = [...new Set(entries.map((e) => steamOf.get(e.userId)).filter((s): s is string => !!s && isSteamId64(s)))];
  try {
    for (let i = 0; i < ids.length; i += 100) {
      for (const s of await fetchSummaries(ids.slice(i, i + 100))) names.set(s.steamId, s.personaName);
    }
  } catch {
    throw new HttpError(503, "Steam is unavailable, so display names could not be re-checked. Nothing was drawn. Try again in a few minutes.", "steam_unavailable");
  }
  // Steam answered but returned nobody at all: treat as an outage rather than stripping every bonus.
  if (ids.length > 0 && names.size === 0) throw new HttpError(503, "Steam returned no profiles, so display names could not be re-checked. Nothing was drawn. Try again in a few minutes.", "steam_unavailable");
  const now = new Date();
  const keep: string[] = [], drop: string[] = [];
  for (const e of entries) {
    const sid = steamOf.get(e.userId);
    (sid && hasBonusTag(names.get(sid), g.bonusNameTag) ? keep : drop).push(e.id);
  }
  if (keep.length) await db.giveawayEntry.updateMany({ where: { id: { in: keep } }, data: { bonusCheckedAt: now } });
  if (drop.length) await db.giveawayEntry.updateMany({ where: { id: { in: drop } }, data: { bonusTickets: 0, bonusCheckedAt: now } });
  return { checked: entries.length, removed: drop.length };
}

export type DrawResult = { winners: number; eligibleEntries: number; totalTickets: number; bonusChecked: number; bonusRemoved: number };

/**
 * Draws the winners: weighted by tickets (1 + name bonus + daily tickets), without replacement, using crypto.randomInt.
 * Allowed once, and only after entries have closed (status CLOSED, or LIVE with the end date passed).
 */
export async function drawWinners(actor: Actor, id: string, reason: string): Promise<DrawResult> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const g = await loadGiveaway(id);
  if (g.status === "DRAWN") throw new HttpError(409, "Winners have already been drawn for this giveaway.", "already_drawn");
  if (!(g.status === "CLOSED" || (g.status === "LIVE" && g.endsAt <= new Date()))) throw new HttpError(409, "Winners can only be drawn after entries have closed.", "not_closed");
  const bonus = await reverifyBonuses(id); // throws 503 when Steam is down: no draw

  return db.$transaction(async (tx) => {
    const now = new Date();
    // Atomic claim: the status flip succeeds for exactly one caller, so a second draw is impossible.
    const claim = await tx.giveaway.updateMany({ where: { id, drawnAt: null, status: { in: ["LIVE", "CLOSED"] } }, data: { status: "DRAWN", drawnAt: now } });
    if (claim.count !== 1) throw new HttpError(409, "Winners have already been drawn for this giveaway.", "already_drawn");
    const pool = await eligibleEntries(tx, id);
    const totalTickets = pool.reduce((s, e) => s + ticketsOf(e), 0);
    const winners = weightedDraw(pool.map((e) => ({ item: e, weight: ticketsOf(e) })), g.winnersCount);
    for (let i = 0; i < winners.length; i++) await tx.giveawayEntry.update({ where: { id: winners[i].id }, data: { wonAt: now, winnerRank: i + 1 } });
    const result: DrawResult = { winners: winners.length, eligibleEntries: pool.length, totalTickets, bonusChecked: bonus.checked, bonusRemoved: bonus.removed };
    await audit({ ...logAs(actor), action: "giveaway.draw", subjectType: "Giveaway", subjectId: id, before: { status: g.status }, after: { status: "DRAWN", method: "weighted, without replacement, crypto.randomInt", winnersWanted: g.winnersCount, ...result, winnerEntryIds: winners.map((w) => w.id) }, reason: why }, tx);
    return result;
  });
}

/**
 * Replaces one winner (disqualified or unresponsive) with one newly drawn entry that takes the same rank.
 * The replaced entry is disqualified with the given reason if it was not already.
 */
export async function redrawOne(actor: Actor, giveawayId: string, winnerEntryId: string, reason: string, expired = false): Promise<{ replacedEntryId: string; newWinnerEntryId: string; rank: number }> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const g = await loadGiveaway(giveawayId);
  if (g.status !== "DRAWN") throw new HttpError(409, "A winner can only be replaced after the draw.", "not_drawn");
  const old = await loadEntry(winnerEntryId);
  if (old.giveawayId !== giveawayId || !old.wonAt || !old.winnerRank) throw new HttpError(409, "That entry is not a current winner of this giveaway.", "not_winner");
  if (old.deliveredAt) throw new HttpError(409, "The prize for this winner is already marked as delivered.", "delivered");
  if (expired && old.tradeUrlEnc) throw new HttpError(409, "Trade link received. Refresh before continuing.", "claim_changed");
  if (!old.tradeUrlEnc && !old.disqualifiedAt && old.emailEnc && (claimDeadline(old)?.getTime() ?? Infinity) > Date.now()) {
    throw new HttpError(409, "Notify this winner and allow 24 hours for the link before replacing them.", "claim_pending");
  }
  await reverifyBonuses(giveawayId);

  return db.$transaction(async (tx) => {
    const now = new Date();
    const released = await tx.giveawayEntry.updateMany({
      where: { id: old.id, wonAt: old.wonAt, deliveredAt: null, tradeUrlEnc: old.tradeUrlEnc, winnerNotifiedAt: old.winnerNotifiedAt },
      data: { wonAt: null, winnerRank: null, winnerNotifiedAt: null, ...(old.disqualifiedAt ? {} : { disqualifiedAt: now, disqualifiedReason: `Replaced as winner: ${why}`.slice(0, 500) }) },
    });
    if (released.count !== 1) throw new HttpError(409, "That entry is not a current winner of this giveaway.", "not_winner");
    const pool = await eligibleEntries(tx, giveawayId);
    const [pick] = weightedDraw(pool.map((e) => ({ item: e, weight: ticketsOf(e) })), 1);
    if (!pick) throw new HttpError(409, "There is no eligible entry left to draw a replacement from. Nothing was changed.", "no_candidates");
    await tx.giveawayEntry.update({ where: { id: pick.id }, data: { wonAt: now, winnerRank: old.winnerRank } });
    await audit({ ...logAs(actor), action: "giveaway.redraw_one", subjectType: "Giveaway", subjectId: giveawayId, before: { winnerEntryId: old.id, rank: old.winnerRank }, after: { winnerEntryId: pick.id, rank: old.winnerRank, eligibleEntries: pool.length, totalTickets: pool.reduce((s, e) => s + ticketsOf(e), 0) }, reason: why }, tx);
    return { replacedEntryId: old.id, newWinnerEntryId: pick.id, rank: old.winnerRank! };
  });
}

export async function disqualifyEntry(actor: Actor, entryId: string, reason: string): Promise<GiveawayEntry> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const e = await loadEntry(entryId);
  if (e.disqualifiedAt) throw new HttpError(409, "This entry is already disqualified.", "already");
  if (e.wonAt) throw new HttpError(409, "This entry is a winner. Use “Redraw one” to disqualify it and draw a replacement.", "winner");
  return db.$transaction(async (tx) => {
    const after = await tx.giveawayEntry.update({ where: { id: entryId }, data: { disqualifiedAt: new Date(), disqualifiedReason: why } });
    await audit({ ...logAs(actor), action: "giveaway.entry.disqualify", subjectType: "GiveawayEntry", subjectId: entryId, after: { giveawayId: e.giveawayId, userId: e.userId }, reason: why }, tx);
    return after;
  });
}

export async function reinstateEntry(actor: Actor, entryId: string, reason: string): Promise<GiveawayEntry> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const e = await loadEntry(entryId);
  if (!e.disqualifiedAt) throw new HttpError(409, "This entry is not disqualified.", "already");
  return db.$transaction(async (tx) => {
    const after = await tx.giveawayEntry.update({ where: { id: entryId }, data: { disqualifiedAt: null, disqualifiedReason: null } });
    await audit({ ...logAs(actor), action: "giveaway.entry.reinstate", subjectType: "GiveawayEntry", subjectId: entryId, before: { disqualifiedReason: e.disqualifiedReason }, after: { giveawayId: e.giveawayId, userId: e.userId }, reason: why }, tx);
    return after;
  });
}

export async function markDelivered(actor: Actor, entryId: string, note: string | undefined | null): Promise<GiveawayEntry> {
  assertCan(actor, "giveaway.manage");
  const e = await loadEntry(entryId);
  if (!e.wonAt || e.disqualifiedAt) throw new HttpError(409, "Only a current winner can be marked as delivered.", "not_winner");
  if (!e.tradeUrlEnc && !e.deliveredAt) throw new HttpError(409, "A trade link is required for delivery.", "missing_link");
  // The note is staff free text: refuse anything that looks like a trade link or an email so contact data stays encrypted.
  const clean = (note ?? "").trim().slice(0, 300);
  if (/tradeoffer|token=|@/i.test(clean)) throw new HttpError(400, "Do not put a trade link or an email address in the delivery note.", "validation");
  return db.$transaction(async (tx) => {
    const after = await tx.giveawayEntry.update({ where: { id: entryId, wonAt: e.wonAt, disqualifiedAt: null }, data: { deliveredAt: e.deliveredAt ?? new Date(), deliveryNote: clean || null } });
    await audit({ ...logAs(actor), action: "giveaway.entry.delivered", subjectType: "GiveawayEntry", subjectId: entryId, after: { giveawayId: e.giveawayId, userId: e.userId, rank: e.winnerRank, hasNote: !!clean } }, tx);
    return after;
  });
}

/** Explicit, audited reveal of one entrant's contact details. The audit record never contains them. */
export async function revealContact(actor: Actor, entryId: string, reason: string): Promise<{ email: string | null; tradeUrl: string | null; marketingOptIn: boolean }> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  const e = await loadEntry(entryId);
  await audit({ ...logAs(actor), action: "giveaway.entry.reveal_contact", subjectType: "GiveawayEntry", subjectId: entryId, after: { giveawayId: e.giveawayId, userId: e.userId }, reason: why });
  return { email: open(e.emailEnc), tradeUrl: open(e.tradeUrlEnc), marketingOptIn: e.marketingOptIn };
}

/* ───────────────────────────── Staff reads ───────────────────────────── */

export type EntryFilters = { q?: string; bonus?: "yes" | "no"; state?: "active" | "disqualified" | "winners" | "delivered"; today?: boolean };

async function entryWhere(giveawayId: string, f: EntryFilters): Promise<Prisma.GiveawayEntryWhereInput> {
  const where: Prisma.GiveawayEntryWhereInput = { giveawayId };
  if (f.bonus === "yes") where.bonusTickets = { gt: 0 };
  if (f.bonus === "no") where.bonusTickets = 0;
  if (f.state === "active") where.disqualifiedAt = null;
  if (f.state === "disqualified") where.disqualifiedAt = { not: null };
  if (f.state === "winners") where.wonAt = { not: null };
  if (f.state === "delivered") where.deliveredAt = { not: null };
  if (f.today) where.createdAt = { gte: startOfUtcDay() };
  const q = (f.q ?? "").trim();
  if (q) {
    const users = await db.user.findMany({ where: /^\d{17}$/.test(q) ? { steamId: q } : { OR: [{ personaName: { contains: q, mode: "insensitive" } }, { steamId: { startsWith: q } }] }, select: { id: true }, take: 500 });
    where.OR = [{ userId: { in: users.map((u) => u.id) } }, { personaAtEntry: { contains: q, mode: "insensitive" } }];
  }
  return where;
}

export function startOfUtcDay(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export type EntryRow = {
  id: string; userId: string; steamId: string | null; persona: string; userState: string | null;
  tickets: number; bonusTickets: number; bonusCheckedAt: Date | null; createdAt: Date; marketingOptIn: boolean;
  hasLink: boolean; notifiedAt: Date | null; claimBy: Date | null;
  disqualifiedAt: Date | null; disqualifiedReason: string | null; wonAt: Date | null; winnerRank: number | null; deliveredAt: Date | null; deliveryNote: string | null;
  /** How many entries in this giveaway (including this one) came from the same hashed IP address. */
  sharedIp: number;
};

export async function listEntries(giveawayId: string, f: EntryFilters, page: { skip: number; take: number }): Promise<{ rows: EntryRow[]; total: number }> {
  const where = await entryWhere(giveawayId, f);
  const [total, entries] = await Promise.all([
    db.giveawayEntry.count({ where }),
    db.giveawayEntry.findMany({ where, orderBy: f.state === "winners" ? [{ winnerRank: "asc" }] : [{ createdAt: "desc" }], skip: page.skip, take: page.take }),
  ]);
  const users = await db.user.findMany({ where: { id: { in: entries.map((e) => e.userId) } }, select: { id: true, steamId: true, personaName: true, state: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const hashes = [...new Set(entries.map((e) => e.ipHash).filter((h): h is string => !!h))];
  const shared = hashes.length ? await db.giveawayEntry.groupBy({ by: ["ipHash"], where: { giveawayId, ipHash: { in: hashes } }, _count: { _all: true } }) : [];
  const sharedBy = new Map(shared.map((s) => [s.ipHash, s._count._all]));
  return {
    total,
    rows: entries.map((e) => {
      const u = byId.get(e.userId);
      return {
        id: e.id, userId: e.userId, steamId: u?.steamId ?? null, persona: u && u.state !== "DELETED" ? u.personaName : e.personaAtEntry, userState: u?.state ?? null,
        tickets: ticketsOf(e), bonusTickets: e.bonusTickets, bonusCheckedAt: e.bonusCheckedAt, createdAt: e.createdAt, marketingOptIn: e.marketingOptIn,
        hasLink: !!e.tradeUrlEnc, notifiedAt: e.winnerNotifiedAt, claimBy: claimDeadline(e),
        disqualifiedAt: e.disqualifiedAt, disqualifiedReason: e.disqualifiedReason, wonAt: e.wonAt, winnerRank: e.winnerRank, deliveredAt: e.deliveredAt, deliveryNote: e.deliveryNote,
        sharedIp: e.ipHash ? sharedBy.get(e.ipHash) ?? 1 : 1,
      };
    }),
  };
}

export async function giveawayStats(giveawayId: string) {
  const [entries, disqualified, withBonus, today, sum, winners, delivered] = await Promise.all([
    db.giveawayEntry.count({ where: { giveawayId } }),
    db.giveawayEntry.count({ where: { giveawayId, disqualifiedAt: { not: null } } }),
    db.giveawayEntry.count({ where: { giveawayId, bonusTickets: { gt: 0 } } }),
    db.giveawayEntry.count({ where: { giveawayId, createdAt: { gte: startOfUtcDay() } } }),
    db.giveawayEntry.aggregate({ where: { giveawayId, disqualifiedAt: null }, _sum: { bonusTickets: true, dailyTickets: true }, _count: { _all: true } }),
    db.giveawayEntry.count({ where: { giveawayId, wonAt: { not: null } } }),
    db.giveawayEntry.count({ where: { giveawayId, deliveredAt: { not: null } } }),
  ]);
  return { entries, disqualified, withBonus, today, totalTickets: sum._count._all + (sum._sum.bonusTickets ?? 0) + (sum._sum.dailyTickets ?? 0), winners, delivered };
}

export const EXPORT_ROW_CAP = 50_000;

/**
 * Rows for the staff CSV export (giveaway.manage, audited). Contains contact details by design: it is what the
 * organiser needs to contact winners and send prizes. The audit record holds counts and filters only.
 */
export async function exportEntries(actor: Actor, giveawayId: string, f: EntryFilters, reason: string): Promise<Record<string, unknown>[]> {
  assertCan(actor, "giveaway.manage");
  const why = reasonOf(reason);
  await loadGiveaway(giveawayId);
  const where = await entryWhere(giveawayId, f);
  const entries = await db.giveawayEntry.findMany({ where, orderBy: { createdAt: "asc" }, take: EXPORT_ROW_CAP });
  const users = await db.user.findMany({ where: { id: { in: entries.map((e) => e.userId) } }, select: { id: true, steamId: true, personaName: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  await audit({ ...logAs(actor), action: "giveaway.export_csv", subjectType: "Giveaway", subjectId: giveawayId, after: { rows: entries.length, filters: { q: f.q ? "[set]" : undefined, bonus: f.bonus, state: f.state, today: f.today || undefined }, includesContactDetails: true }, reason: why });
  return entries.map((e) => ({
    entry_id: e.id, steam_id: byId.get(e.userId)?.steamId ?? "", name: byId.get(e.userId)?.personaName ?? e.personaAtEntry, tickets: ticketsOf(e), bonus_tickets: e.bonusTickets,
    entered_at: e.createdAt, disqualified: e.disqualifiedAt ? "yes" : "no", disqualified_reason: e.disqualifiedReason ?? "", winner_rank: e.winnerRank ?? "", delivered_at: e.deliveredAt ?? "",
    marketing_opt_in: e.marketingOptIn ? "yes" : "no", email: open(e.emailEnc) ?? "", trade_link: open(e.tradeUrlEnc) ?? "",
  }));
}
export const EXPORT_COLUMNS = ["entry_id", "steam_id", "name", "tickets", "bonus_tickets", "entered_at", "disqualified", "disqualified_reason", "winner_rank", "delivered_at", "marketing_opt_in", "email", "trade_link"];

/* ───────────────────────────── Retention ───────────────────────────── */

/**
 * Erases contact details once a giveaway ended more than CONTACT_RETENTION_DAYS ago: the trade link always,
 * the email unless the entrant opted in to marketing email. Called by the daily retention job.
 */
export async function purgeGiveawayContactData(now = new Date()): Promise<{ tradeLinks: number; emails: number }> {
  const cutoff = new Date(now.getTime() - CONTACT_RETENTION_DAYS * 86400_000);
  const old = (await db.giveaway.findMany({ where: { endsAt: { lt: cutoff } }, select: { id: true } })).map((g) => g.id);
  if (!old.length) return { tradeLinks: 0, emails: 0 };
  const [t, e] = await Promise.all([
    db.giveawayEntry.updateMany({ where: { giveawayId: { in: old }, OR: [{ tradeUrlEnc: { not: "" } }, { ipHash: { not: null } }] }, data: { tradeUrlEnc: "", ipHash: null } }),
    db.giveawayEntry.updateMany({ where: { giveawayId: { in: old }, marketingOptIn: false, emailEnc: { not: "" } }, data: { emailEnc: "" } }),
  ]);
  return { tradeLinks: t.count, emails: e.count };
}
