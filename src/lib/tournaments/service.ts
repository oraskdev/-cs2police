/**
 * Community tournament organizer (no wagering, no entry fees, no prizes handled here).
 * Visibility: organizer, staff moderators, participants (entry players and members of entered teams) and invited
 * players can open a tournament; anyone else only if the organizer made it public and staff have not hidden it.
 * Everyone else gets 404.
 */
import type { Prisma, Tournament, TournamentEntry, TournamentMatch, User } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/ratelimit";
import { can } from "@/lib/rbac";
import { HttpError } from "@/lib/session";
import { cleanLine, cleanText, validTimeZone, zonedToUtc } from "@/lib/community/text";
import {
  MAX_ENTRIES, changedMatches, eliminationPlacements, generate, resolve, standings,
  type Format, type MatchDef, type Resolution, type Result, type Src,
} from "./engine";

type Viewer = Pick<User, "id" | "role"> | null;

export const FORMATS = ["SINGLE_ELIM", "DOUBLE_ELIM", "ROUND_ROBIN"] as const;
export const FORMAT_LABEL: Record<string, string> = { SINGLE_ELIM: "Single elimination", DOUBLE_ELIM: "Double elimination", ROUND_ROBIN: "Round robin" };
export const ACTIVE_LIMIT = 20;

const NOT_FOUND = () => new HttpError(404, "Tournament not found.", "not_found");
const parse = <T extends z.ZodType>(s: T, v: unknown): z.infer<T> => {
  const r = s.safeParse(v);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  return r.data;
};

/* ───────────────────────────── Access ───────────────────────────── */

type Access = { organizer: boolean; staff: boolean; participant: boolean; invited: boolean; managedEntryIds: Set<string>; canView: boolean };

async function accessFor(viewer: Viewer, t: Tournament & { entries: TournamentEntry[] }): Promise<Access> {
  const staff = !!viewer && can(viewer.role, "cases.moderate");
  const organizer = !!viewer && viewer.id === t.organizerId;
  const managed = new Set<string>();
  let participant = false, invited = false;
  if (viewer) {
    const teamIds = [...new Set(t.entries.flatMap((e) => (e.teamId ? [e.teamId] : [])))];
    const memberships = teamIds.length ? await db.teamMember.findMany({ where: { userId: viewer.id, teamId: { in: teamIds } } }) : [];
    const roleIn = new Map(memberships.map((m) => [m.teamId, m.role]));
    for (const e of t.entries) {
      if (e.status === "WITHDRAWN") continue;
      const own = e.userId === viewer.id;
      const role = e.teamId ? roleIn.get(e.teamId) : undefined;
      if (e.status === "INVITED") { if (own) invited = true; continue; }
      if (own || role) participant = true;
      if (own || role === "OWNER" || role === "CAPTAIN") managed.add(e.id);
    }
  }
  const isPublic = t.visibility === "PUBLIC" && !t.hiddenByAdminAt;
  return { organizer, staff, participant, invited, managedEntryIds: managed, canView: organizer || staff || participant || invited || isPublic };
}

async function load(viewer: Viewer, id: string) {
  if (!id || id.length > 40) throw NOT_FOUND();
  const t = await db.tournament.findUnique({ where: { id }, include: { entries: { orderBy: [{ seed: "asc" }, { createdAt: "asc" }] }, matches: true } });
  if (!t) throw NOT_FOUND();
  const access = await accessFor(viewer, t);
  if (!access.canView) throw NOT_FOUND();
  return { t, access };
}

function requireOrganizer(a: Access) {
  if (!a.organizer && !a.staff) throw new HttpError(403, "Only the organizer can do this.", "forbidden");
}

/* ───────────────────────────── Create / update ───────────────────────────── */

const SCHEDULE = { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(), time: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(), timezone: z.string().refine(validTimeZone, "unknown time zone").optional() };
const FIELDS = {
  name: z.string().trim().min(3).max(60),
  description: z.string().max(2000),
  format: z.enum(FORMATS),
  visibility: z.enum(["PRIVATE", "PUBLIC"]),
  openRegistration: z.boolean(),
  maxEntries: z.number().int().min(2).max(MAX_ENTRIES),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
};
export const CREATE_SCHEMA = z.object({
  ...FIELDS,
  description: FIELDS.description.default(""),
  visibility: FIELDS.visibility.default("PRIVATE"),
  openRegistration: FIELDS.openRegistration.default(false),
  maxEntries: FIELDS.maxEntries.default(16),
  bestOf: FIELDS.bestOf.default(1),
  ...SCHEDULE,
}).strict();
// No defaults here: a PATCH must only change the fields it names.
export const PATCH_SCHEMA = z.object({ ...FIELDS, ...SCHEDULE }).partial().extend({ status: z.enum(["CANCELLED"]).optional() }).strict();

export async function createTournament(user: Pick<User, "id">, input: unknown) {
  const d = parse(CREATE_SCHEMA, input);
  const rl = await rateLimit(`tournament-create:${user.id}`, 5, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many tournaments created. Try again later.", "rate_limited");
  const active = await db.tournament.count({ where: { organizerId: user.id, status: { in: ["DRAFT", "IN_PROGRESS"] } } });
  if (active >= ACTIVE_LIMIT) throw new HttpError(409, `You can run up to ${ACTIVE_LIMIT} tournaments at a time.`, "limit");
  const tz = d.timezone ?? "UTC";
  const startsAt = d.date ? zonedToUtc(d.date, d.time ?? "18:00", tz) : null;
  const t = await db.tournament.create({
    data: {
      organizerId: user.id, name: cleanLine(d.name, 60), description: cleanText(d.description, 2000), format: d.format, visibility: d.visibility,
      openRegistration: d.visibility === "PUBLIC" && d.openRegistration, maxEntries: d.maxEntries, bestOf: d.bestOf, startsAt, timezone: tz,
    },
  });
  return { id: t.id };
}

export async function updateTournament(viewer: Viewer, id: string, input: unknown) {
  const { t, access } = await load(viewer, id);
  requireOrganizer(access);
  const d = parse(PATCH_SCHEMA, input);
  const structural = d.format !== undefined || d.maxEntries !== undefined || d.bestOf !== undefined;
  if (structural && t.status !== "DRAFT") throw new HttpError(409, "Format, size and best-of can only change before the tournament starts.", "conflict");
  if (d.maxEntries !== undefined && d.maxEntries < t.entries.filter((e) => e.status !== "WITHDRAWN").length) throw new HttpError(409, "More entries are registered than that limit.", "conflict");
  const tz = d.timezone ?? t.timezone;
  const data: Prisma.TournamentUpdateInput = {
    ...(d.name ? { name: cleanLine(d.name, 60) } : {}),
    ...(d.description !== undefined ? { description: cleanText(d.description, 2000) } : {}),
    ...(d.format ? { format: d.format } : {}),
    ...(d.visibility ? { visibility: d.visibility } : {}),
    ...(d.openRegistration !== undefined || d.visibility ? { openRegistration: (d.visibility ?? t.visibility) === "PUBLIC" && (d.openRegistration ?? t.openRegistration) } : {}),
    ...(d.maxEntries ? { maxEntries: d.maxEntries } : {}),
    ...(d.bestOf ? { bestOf: d.bestOf } : {}),
    ...(d.timezone ? { timezone: tz } : {}),
    ...(d.date !== undefined ? { startsAt: d.date ? zonedToUtc(d.date, d.time ?? "18:00", tz) : null } : {}),
    ...(d.status === "CANCELLED" ? { status: "CANCELLED" } : {}),
  };
  await db.tournament.update({ where: { id }, data });
  return { ok: true };
}

export async function deleteTournament(viewer: Viewer, id: string) {
  const { access } = await load(viewer, id);
  if (!access.organizer && !access.staff) throw new HttpError(403, "Only the organizer can delete a tournament.", "forbidden");
  await db.tournament.delete({ where: { id } });
}

/* ───────────────────────────── Entries ───────────────────────────── */

export const ENTRY_ACTION = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add_named"), name: z.string().trim().min(2).max(40) }).strict(),
  z.object({ action: z.literal("add_team"), teamId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("invite_user"), who: z.string().trim().min(2).max(64) }).strict(),
  z.object({ action: z.literal("invite_link"), days: z.number().int().min(1).max(30).default(7), maxUses: z.number().int().min(1).max(MAX_ENTRIES).default(16) }).strict(),
  z.object({ action: z.literal("respond"), entryId: z.string().max(40), accept: z.boolean() }).strict(),
  z.object({ action: z.literal("remove"), entryId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("seed"), order: z.array(z.string().max(40)).max(MAX_ENTRIES) }).strict(),
]);

function activeEntries(entries: TournamentEntry[]) {
  return entries.filter((e) => e.status !== "WITHDRAWN");
}

async function assertRoom(t: Tournament & { entries: TournamentEntry[] }) {
  if (t.status !== "DRAFT") throw new HttpError(409, "Registration is closed: the tournament has started.", "registration_closed");
  if (activeEntries(t.entries).length >= t.maxEntries) throw new HttpError(409, "The tournament is full.", "full");
}

async function captainOf(userId: string, teamId: string) {
  const m = await db.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } }, include: { team: true } });
  // Not a member → the team does not exist for this user.
  if (!m) throw new HttpError(404, "Team not found.", "not_found");
  if (m.role !== "OWNER" && m.role !== "CAPTAIN") throw new HttpError(403, "Only the team owner or a captain can register the team.", "forbidden");
  return m.team;
}

function duplicate(t: { entries: TournamentEntry[] }, by: { teamId?: string; userId?: string }) {
  return activeEntries(t.entries).some((e) => (by.teamId && e.teamId === by.teamId) || (by.userId && !e.teamId && e.userId === by.userId));
}

export async function entryAction(viewer: Viewer, id: string, input: unknown) {
  if (!viewer) throw new HttpError(401, "Sign in with Steam to continue.", "unauthenticated");
  const { t, access } = await load(viewer, id);
  const a = parse(ENTRY_ACTION, input);
  switch (a.action) {
    case "add_named": {
      requireOrganizer(access);
      await assertRoom(t);
      const e = await db.tournamentEntry.create({ data: { tournamentId: id, name: cleanLine(a.name, 40) } });
      return { id: e.id };
    }
    case "add_team": {
      requireOrganizer(access);
      await assertRoom(t);
      const team = await captainOf(viewer.id, a.teamId);
      if (duplicate(t, { teamId: team.id })) throw new HttpError(409, "That team is already registered.", "duplicate");
      const e = await db.tournamentEntry.create({ data: { tournamentId: id, name: team.tag ? `${team.name} [${team.tag}]` : team.name, teamId: team.id, userId: viewer.id } });
      return { id: e.id };
    }
    case "invite_user": {
      requireOrganizer(access);
      await assertRoom(t);
      const rl = await rateLimit(`tournament-invite:${viewer.id}`, 60, 3600);
      if (!rl.ok) throw new HttpError(429, "Too many invites. Try again later.", "rate_limited");
      const users = /^7656119\d{10}$/.test(a.who)
        ? await db.user.findMany({ where: { steamId: a.who, state: "ACTIVE" }, select: { id: true, personaName: true }, take: 1 })
        : await db.user.findMany({ where: { personaName: { equals: a.who, mode: "insensitive" }, state: "ACTIVE" }, select: { id: true, personaName: true }, take: 2 });
      if (!users.length) throw new HttpError(404, "No registered player found. Ask them to sign in once, or use their SteamID64.", "not_found");
      if (users.length > 1) throw new HttpError(409, "Several players use that name. Invite them by SteamID64 instead.", "ambiguous");
      if (duplicate(t, { userId: users[0].id }) ) throw new HttpError(409, "That player is already invited or registered.", "duplicate");
      const e = await db.tournamentEntry.create({ data: { tournamentId: id, name: cleanLine(users[0].personaName, 40), userId: users[0].id, status: "INVITED" } });
      return { id: e.id };
    }
    case "invite_link": {
      requireOrganizer(access);
      if (t.status !== "DRAFT") throw new HttpError(409, "Registration is closed.", "registration_closed");
      const token = randomToken(24);
      await db.tournamentInvite.create({ data: { tournamentId: id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + a.days * 86400_000), maxUses: a.maxUses } });
      return { url: `${env.origin}/tournaments/${id}?invite=${encodeURIComponent(token)}`, token };
    }
    case "respond": {
      const e = t.entries.find((x) => x.id === a.entryId && x.userId === viewer.id && x.status === "INVITED");
      if (!e) throw new HttpError(404, "Invite not found.", "not_found");
      if (!a.accept) { await db.tournamentEntry.update({ where: { id: e.id }, data: { status: "WITHDRAWN" } }); return { ok: true }; }
      if (t.status !== "DRAFT") throw new HttpError(409, "Registration is closed.", "registration_closed");
      await db.tournamentEntry.update({ where: { id: e.id }, data: { status: "CONFIRMED" } });
      return { ok: true };
    }
    case "remove": {
      const e = t.entries.find((x) => x.id === a.entryId && x.status !== "WITHDRAWN");
      if (!e) throw new HttpError(404, "Entry not found.", "not_found");
      if (!access.organizer && !access.staff && !access.managedEntryIds.has(e.id)) throw new HttpError(403, "Only the organizer or the entry's manager can withdraw it.", "forbidden");
      if (t.status !== "DRAFT") throw new HttpError(409, "Entries cannot be withdrawn after the tournament has started.", "conflict");
      await db.tournamentEntry.delete({ where: { id: e.id } });
      return { ok: true };
    }
    case "seed": {
      requireOrganizer(access);
      if (t.status !== "DRAFT") throw new HttpError(409, "Seeding is fixed once the tournament starts.", "conflict");
      const active = activeEntries(t.entries);
      const ids = new Set(active.map((e) => e.id));
      if (a.order.length !== ids.size || a.order.some((x) => !ids.has(x)) || new Set(a.order).size !== a.order.length) throw new HttpError(400, "order must list every entry exactly once.", "validation");
      await db.$transaction(a.order.map((eid, i) => db.tournamentEntry.update({ where: { id: eid }, data: { seed: i + 1 } })));
      return { ok: true };
    }
  }
}

export const REGISTER_SCHEMA = z.object({ token: z.string().max(100).optional(), teamId: z.string().max(40).optional() }).strict();

/** Self-registration by invite link, or into an open public tournament. A team is registered by its owner or a captain. */
export async function register(viewer: Viewer, id: string, input: unknown) {
  if (!viewer) throw new HttpError(401, "Sign in with Steam to continue.", "unauthenticated");
  const d = parse(REGISTER_SCHEMA, input);
  const rl = await rateLimit(`tournament-register:${viewer.id}`, 20, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many attempts. Try again later.", "rate_limited");
  const t = await db.tournament.findUnique({ where: { id }, include: { entries: true } });
  if (!t) throw NOT_FOUND();
  let invite: { id: string; maxUses: number } | null = null;
  if (d.token) {
    const inv = await db.tournamentInvite.findUnique({ where: { tokenHash: sha256(d.token) } });
    if (!inv || inv.tournamentId !== id || inv.revokedAt) throw NOT_FOUND();
    if (inv.expiresAt <= new Date()) throw new HttpError(410, "This invite link has expired.", "invite_expired");
    if (inv.uses >= inv.maxUses) throw new HttpError(410, "This invite link has been used up.", "invite_used");
    invite = inv;
  } else {
    const access = await accessFor(viewer, t);
    if (!access.canView) throw NOT_FOUND();
    if (!(t.visibility === "PUBLIC" && t.openRegistration && !t.hiddenByAdminAt)) throw new HttpError(403, "Registration is by invitation only.", "invite_only");
  }
  await assertRoom(t);
  let entry: Prisma.TournamentEntryUncheckedCreateInput;
  if (d.teamId) {
    const team = await captainOf(viewer.id, d.teamId);
    if (duplicate(t, { teamId: team.id })) throw new HttpError(409, "That team is already registered.", "duplicate");
    entry = { tournamentId: id, name: team.tag ? `${team.name} [${team.tag}]` : team.name, teamId: team.id, userId: viewer.id };
  } else {
    if (duplicate(t, { userId: viewer.id })) throw new HttpError(409, "You are already registered.", "duplicate");
    const u = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { personaName: true } });
    entry = { tournamentId: id, name: cleanLine(u.personaName, 40), userId: viewer.id };
  }
  if (invite) {
    const claimed = await db.tournamentInvite.updateMany({ where: { id: invite.id, uses: { lt: invite.maxUses } }, data: { uses: { increment: 1 } } });
    if (!claimed.count) throw new HttpError(410, "This invite link has been used up.", "invite_used");
  }
  const e = await db.tournamentEntry.create({ data: entry });
  return { id: e.id };
}

/* ───────────────────────────── Start & bracket ───────────────────────────── */

const toDef = (m: TournamentMatch): MatchDef => ({ code: m.code, bracket: m.bracket as MatchDef["bracket"], round: m.round, idx: m.idx, srcA: m.srcA as Src, srcB: m.srcB as Src });
const toResult = (m: TournamentMatch): Result | undefined => (m.status === "CONFIRMED" && m.winner ? { winner: m.winner as Result["winner"], scoreA: m.scoreA, scoreB: m.scoreB, roundsA: m.roundsA, roundsB: m.roundsB } : undefined);

function seeded(entries: TournamentEntry[]): string[] {
  return entries.filter((e) => e.status === "CONFIRMED" && e.seed !== null).sort((a, b) => a.seed! - b.seed!).map((e) => e.id);
}

function resolveAll(t: { format: string; entries: TournamentEntry[]; matches: TournamentMatch[] }, override?: { code: string; result: Result | undefined }) {
  const results: Record<string, Result | undefined> = Object.fromEntries(t.matches.map((m) => [m.code, toResult(m)]));
  if (override) results[override.code] = override.result;
  return { resolution: resolve(t.format as Format, t.matches.map(toDef), seeded(t.entries), results), results };
}

export async function startTournament(viewer: Viewer, id: string) {
  const { t, access } = await load(viewer, id);
  requireOrganizer(access);
  if (t.status !== "DRAFT") throw new HttpError(409, "This tournament has already started.", "conflict");
  const confirmed = t.entries.filter((e) => e.status === "CONFIRMED");
  if (confirmed.length < 2) throw new HttpError(409, "At least two confirmed entries are needed to start.", "too_few");
  // Seeds: the organizer's order where given, then registration order.
  const order = [...confirmed].sort((a, b) => (a.seed ?? 1e9) - (b.seed ?? 1e9) || a.createdAt.getTime() - b.createdAt.getTime());
  const ids = order.map((e) => e.id);
  const defs = generate(t.format as Format, ids);
  await db.$transaction(async (tx) => {
    const ok = await tx.tournament.updateMany({ where: { id, status: "DRAFT" }, data: { status: "IN_PROGRESS" } });
    if (!ok.count) throw new HttpError(409, "This tournament has already started.", "conflict");
    await tx.tournamentEntry.updateMany({ where: { tournamentId: id, status: "INVITED" }, data: { status: "WITHDRAWN" } });
    for (let i = 0; i < ids.length; i++) await tx.tournamentEntry.update({ where: { id: ids[i] }, data: { seed: i + 1 } });
    await tx.tournamentInvite.updateMany({ where: { tournamentId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.tournamentMatch.createMany({ data: defs.map((d) => ({ tournamentId: id, code: d.code, bracket: d.bracket, round: d.round, idx: d.idx, srcA: d.srcA as Prisma.InputJsonValue, srcB: d.srcB as Prisma.InputJsonValue })) });
  });
  return { ok: true, matches: defs.length };
}

/* ───────────────────────────── Scores ───────────────────────────── */

const SCORE = { scoreA: z.number().int().min(0).max(5), scoreB: z.number().int().min(0).max(5), roundsA: z.number().int().min(0).max(300).optional().nullable(), roundsB: z.number().int().min(0).max(300).optional().nullable() };
export const MATCH_ACTION = z.discriminatedUnion("action", [
  z.object({ action: z.literal("report"), ...SCORE }).strict(),
  z.object({ action: z.literal("confirm") }).strict(),
  z.object({ action: z.literal("dispute"), note: z.string().trim().min(5).max(500) }).strict(),
  z.object({ action: z.literal("set"), ...SCORE }).strict(),
  z.object({ action: z.literal("reset") }).strict(),
]);

function winnerOf(format: string, bestOf: number, s: { scoreA: number; scoreB: number }): "A" | "B" | "D" {
  const need = Math.ceil(bestOf / 2);
  if (s.scoreA > need || s.scoreB > need) throw new HttpError(400, `In a best of ${bestOf}, a side wins at most ${need} map${need === 1 ? "" : "s"}.`, "validation");
  if (s.scoreA === s.scoreB) {
    if (format !== "ROUND_ROBIN") throw new HttpError(400, "Elimination matches need a winner.", "validation");
    return "D";
  }
  return s.scoreA > s.scoreB ? "A" : "B";
}

/** Organizer/staff edits must not silently rewrite later matches that already have a reported or confirmed result. */
function assertNoDownstreamDamage(t: { format: string; entries: TournamentEntry[]; matches: TournamentMatch[] }, code: string, result: Result | undefined) {
  const before = resolveAll(t).resolution;
  const after = resolveAll(t, { code, result }).resolution;
  const changed = new Set(changedMatches(before, after));
  const blocked = t.matches.filter((m) => changed.has(m.code) && m.code !== code && (m.status !== "OPEN" || m.scoreA !== null));
  if (blocked.length) throw new HttpError(409, `Reset the later match${blocked.length === 1 ? "" : "es"} first: ${blocked.map((m) => m.code).join(", ")}.`, "downstream_results");
}

async function finishIfComplete(id: string) {
  const t = await db.tournament.findUniqueOrThrow({ where: { id }, include: { entries: true, matches: true } });
  const { resolution } = resolveAll(t);
  const status = resolution.complete ? "COMPLETED" : "IN_PROGRESS";
  if (t.status !== status && (t.status === "IN_PROGRESS" || t.status === "COMPLETED")) await db.tournament.update({ where: { id }, data: { status, completedAt: resolution.complete ? new Date() : null } });
}

export async function matchAction(viewer: Viewer, id: string, matchId: string, input: unknown) {
  if (!viewer) throw new HttpError(401, "Sign in with Steam to continue.", "unauthenticated");
  const { t, access } = await load(viewer, id);
  const m = t.matches.find((x) => x.id === matchId);
  if (!m) throw new HttpError(404, "Match not found.", "not_found");
  if (t.status !== "IN_PROGRESS" && t.status !== "COMPLETED") throw new HttpError(409, "This tournament is not running.", "not_running");
  const a = parse(MATCH_ACTION, input);
  const rl = await rateLimit(`tournament-score:${viewer.id}`, 120, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many score changes. Try again later.", "rate_limited");
  const { resolution } = resolveAll(t);
  const r = resolution.matches.get(m.code)!;
  const sideA = r.a.kind === "entry" ? r.a.id : null, sideB = r.b.kind === "entry" ? r.b.id : null;
  const mySide: "A" | "B" | null = sideA && access.managedEntryIds.has(sideA) ? "A" : sideB && access.managedEntryIds.has(sideB) ? "B" : null;
  const boss = access.organizer || access.staff;
  const playable = r.state === "ready" || r.state === "done";
  if (!playable) throw new HttpError(409, "This match is not ready to be played yet.", "not_ready");

  switch (a.action) {
    case "report": {
      if (!mySide && !boss) throw new HttpError(403, "Only the two sides or the organizer can report this score.", "forbidden");
      if (m.status === "CONFIRMED") throw new HttpError(409, "This result is already confirmed. Ask the organizer to correct it.", "conflict");
      const winner = winnerOf(t.format, t.bestOf, a);
      // The organizer's own report is authoritative; a side's report waits for the other side.
      const confirm = boss && !mySide;
      await db.tournamentMatch.update({ where: { id: m.id }, data: { scoreA: a.scoreA, scoreB: a.scoreB, roundsA: a.roundsA ?? null, roundsB: a.roundsB ?? null, winner, status: confirm ? "CONFIRMED" : "REPORTED", reportedById: viewer.id, reportedSide: mySide, confirmedById: confirm ? viewer.id : null, disputeNote: null } });
      if (confirm) await finishIfComplete(id);
      return { status: confirm ? "CONFIRMED" : "REPORTED" };
    }
    case "confirm": {
      if (m.status !== "REPORTED") throw new HttpError(409, "There is no reported score waiting for confirmation.", "conflict");
      const otherSide = mySide && mySide !== m.reportedSide;
      if (!otherSide && !boss) throw new HttpError(403, "The other side or the organizer must confirm this score.", "forbidden");
      await db.tournamentMatch.update({ where: { id: m.id }, data: { status: "CONFIRMED", confirmedById: viewer.id } });
      await finishIfComplete(id);
      return { status: "CONFIRMED" };
    }
    case "dispute": {
      if (m.status !== "REPORTED") throw new HttpError(409, "Only a reported score can be disputed.", "conflict");
      if (!mySide || mySide === m.reportedSide) throw new HttpError(403, "Only the other side can dispute this score.", "forbidden");
      await db.tournamentMatch.update({ where: { id: m.id }, data: { status: "DISPUTED", disputeNote: cleanText(a.note, 500) } });
      return { status: "DISPUTED" };
    }
    case "set": {
      if (!boss) throw new HttpError(403, "Only the organizer can set a result.", "forbidden");
      const winner = winnerOf(t.format, t.bestOf, a);
      const result: Result = { winner, scoreA: a.scoreA, scoreB: a.scoreB, roundsA: a.roundsA ?? null, roundsB: a.roundsB ?? null };
      assertNoDownstreamDamage(t, m.code, result);
      await db.tournamentMatch.update({ where: { id: m.id }, data: { scoreA: a.scoreA, scoreB: a.scoreB, roundsA: a.roundsA ?? null, roundsB: a.roundsB ?? null, winner, status: "CONFIRMED", reportedById: viewer.id, reportedSide: null, confirmedById: viewer.id } });
      await finishIfComplete(id);
      return { status: "CONFIRMED" };
    }
    case "reset": {
      if (!boss) throw new HttpError(403, "Only the organizer can reset a result.", "forbidden");
      assertNoDownstreamDamage(t, m.code, undefined);
      await db.tournamentMatch.update({ where: { id: m.id }, data: { scoreA: null, scoreB: null, roundsA: null, roundsB: null, winner: null, status: "OPEN", reportedById: null, reportedSide: null, confirmedById: null, disputeNote: null } });
      await finishIfComplete(id);
      return { status: "OPEN" };
    }
  }
}

/* ───────────────────────────── Views ───────────────────────────── */

export async function listTournaments(viewer: Viewer) {
  const pub = await db.tournament.findMany({ where: { visibility: "PUBLIC", hiddenByAdminAt: null, status: { not: "CANCELLED" } }, orderBy: { updatedAt: "desc" }, take: 30, include: { _count: { select: { entries: true } } } });
  if (!viewer) return { mine: [], participating: [], invited: [], public: pub.map(card) };
  const memberships = await db.teamMember.findMany({ where: { userId: viewer.id }, select: { teamId: true } });
  const teamIds = memberships.map((m) => m.teamId);
  const [mine, part] = await Promise.all([
    db.tournament.findMany({ where: { organizerId: viewer.id }, orderBy: { updatedAt: "desc" }, take: 50, include: { _count: { select: { entries: true } } } }),
    db.tournamentEntry.findMany({ where: { OR: [{ userId: viewer.id }, ...(teamIds.length ? [{ teamId: { in: teamIds } }] : [])], status: { in: ["CONFIRMED", "INVITED"] } }, include: { tournament: { include: { _count: { select: { entries: true } } } } }, take: 100 }),
  ]);
  const seen = new Set(mine.map((x) => x.id));
  const participating = part.filter((e) => e.status === "CONFIRMED" && !seen.has(e.tournamentId) && (seen.add(e.tournamentId), true)).map((e) => card(e.tournament));
  const invited = part.filter((e) => e.status === "INVITED" && e.userId === viewer.id).map((e) => ({ ...card(e.tournament), entryId: e.id }));
  return { mine: mine.map(card), participating, invited, public: pub.map(card) };
}

function card(t: Tournament & { _count: { entries: number } }) {
  return { id: t.id, name: t.name, format: t.format, formatLabel: FORMAT_LABEL[t.format], status: t.status, visibility: t.visibility, entries: t._count.entries, maxEntries: t.maxEntries, startsAt: t.startsAt?.toISOString() ?? null, timezone: t.timezone };
}

export async function getTournament(viewer: Viewer, id: string) {
  const { t, access } = await load(viewer, id);
  const insider = access.organizer || access.staff || access.participant;
  const { resolution, results } = t.status === "IN_PROGRESS" || t.status === "COMPLETED" ? resolveAll(t) : { resolution: null as Resolution | null, results: {} };
  const entryName = new Map(t.entries.map((e) => [e.id, e.name]));
  const visibleEntries = t.entries.filter((e) => e.status === "CONFIRMED" || (insider && e.status === "INVITED") || (access.invited && e.userId === viewer?.id && e.status === "INVITED"));
  const slot = (s: { kind: string; id?: string }) => (s.kind === "entry" ? { entryId: s.id!, name: entryName.get(s.id!) ?? "?" } : { entryId: null, name: s.kind === "dead" ? "—" : "TBD" });
  const matches = resolution ? t.matches.map((m) => {
    const r = resolution.matches.get(m.code)!;
    const a = slot(r.a), b = slot(r.b);
    const mine = (a.entryId && access.managedEntryIds.has(a.entryId)) ? "A" : (b.entryId && access.managedEntryIds.has(b.entryId)) ? "B" : null;
    return {
      id: m.id, code: m.code, bracket: m.bracket, round: m.round, idx: m.idx, a, b, state: r.state,
      status: m.status, scoreA: m.scoreA, scoreB: m.scoreB, roundsA: m.roundsA, roundsB: m.roundsB, winner: r.state === "done" ? m.winner : r.state === "walkover" ? (r.a.kind === "entry" ? "A" : "B") : null,
      reportedSide: insider ? m.reportedSide : null, disputeNote: access.organizer || access.staff || mine ? m.disputeNote : null, mySide: mine,
    };
  }).sort((x, y) => order(x.bracket) - order(y.bracket) || x.round - y.round || x.idx - y.idx) : [];
  const ids = seeded(t.entries);
  return {
    tournament: {
      id: t.id, name: t.name, description: t.description, format: t.format, formatLabel: FORMAT_LABEL[t.format], status: t.status, visibility: t.visibility,
      openRegistration: t.openRegistration, maxEntries: t.maxEntries, bestOf: t.bestOf, startsAt: t.startsAt?.toISOString() ?? null, timezone: t.timezone,
      hidden: !!t.hiddenByAdminAt, completedAt: t.completedAt?.toISOString() ?? null, createdAt: t.createdAt.toISOString(),
    },
    me: { organizer: access.organizer, staff: access.staff, participant: access.participant, invitedEntryId: viewer ? t.entries.find((e) => e.userId === viewer.id && e.status === "INVITED")?.id ?? null : null, managedEntryIds: [...access.managedEntryIds], signedIn: !!viewer },
    entries: visibleEntries.map((e) => ({ id: e.id, name: e.name, seed: e.seed, kind: e.teamId ? "team" : e.userId ? "player" : "named", status: e.status, mine: access.managedEntryIds.has(e.id) })),
    matches,
    disputes: access.organizer || access.staff ? matches.filter((m) => m.status === "DISPUTED").length : 0,
    standings: resolution && t.format === "ROUND_ROBIN" ? standings(ids, resolution, results).map((s) => ({ ...s, name: entryName.get(s.entryId) ?? "?" })) : [],
    placements: resolution && t.format !== "ROUND_ROBIN" ? eliminationPlacements(t.format as Format, resolution, ids).map((p) => ({ ...p, name: entryName.get(p.entryId) ?? "?" })) : [],
    championId: resolution?.championId ?? null,
  };
}

const order = (b: string) => (b === "W" ? 0 : b === "L" ? 1 : b === "GF" ? 2 : 3);

/** Indexable only when the organizer opted into a public page, staff have not hidden it, and it is finished. */
export function indexable(t: { visibility: string; status: string; hidden: boolean }) {
  return t.visibility === "PUBLIC" && t.status === "COMPLETED" && !t.hidden;
}

export async function previewTournamentInvite(id: string, token: string) {
  const inv = token && token.length <= 100 ? await db.tournamentInvite.findUnique({ where: { tokenHash: sha256(token) }, include: { tournament: { select: { id: true, name: true, status: true } } } }) : null;
  if (!inv || inv.tournamentId !== id || inv.revokedAt) return { status: "invalid" as const };
  if (inv.expiresAt <= new Date()) return { status: "expired" as const };
  if (inv.uses >= inv.maxUses) return { status: "used" as const };
  return { status: "ok" as const, name: inv.tournament.name, expiresAt: inv.expiresAt.toISOString() };
}
