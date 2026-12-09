/**
 * Private team workspace. Tenant isolation rule: every read and write goes through `membership()`, which answers 404
 * for anyone who is not a member (the team's existence is never disclosed), and every sub-record is matched together
 * with its teamId so an id from another team is "not found" too.
 */
import type { Prisma, TeamMember } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/session";
import { compatibility, configText, isTextConfig } from "@/lib/config-vault";
import { isBlockedEitherWay } from "./finder";
import { MAP_SLUGS, cleanLine, cleanText, validTimeZone, zonedToUtc } from "./text";

export const ROLE_RANK = { MEMBER: 1, CAPTAIN: 2, OWNER: 3 } as const;
export type TeamRole = keyof typeof ROLE_RANK;
export const LIMITS = { teamsPerUser: 10, membersPerTeam: 20, notes: 200, events: 300, matches: 500, boards: 50, configs: 100, pendingInvites: 30, noteBody: 8000 } as const;

const NOT_FOUND = () => new HttpError(404, "Team not found.", "not_found");
const itemNotFound = () => new HttpError(404, "Not found.", "not_found");

export async function membership(userId: string, teamId: string): Promise<TeamMember> {
  if (!teamId || teamId.length > 40) throw NOT_FOUND();
  const m = await db.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
  if (!m) throw NOT_FOUND();
  return m;
}

function need(m: TeamMember, role: TeamRole) {
  if (ROLE_RANK[m.role as TeamRole] < ROLE_RANK[role]) throw new HttpError(403, role === "OWNER" ? "Only the team owner can do this." : "Only the owner or a captain can do this.", "forbidden");
}

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  return r.data;
}

/* ───────────────────────────── Teams ───────────────────────────── */

export const TEAM_SCHEMA = z.object({
  name: z.string().trim().min(2).max(40),
  tag: z.string().trim().max(6).regex(/^[A-Za-z0-9!?._-]*$/, "letters, digits and !?._- only").optional().nullable(),
}).strict();
export const TEAM_PATCH = TEAM_SCHEMA.partial().extend({ favoriteMaps: z.array(z.string().refine((m) => MAP_SLUGS.includes(m), "unknown map")).max(10).optional() }).strict();

export async function listMyTeams(userId: string) {
  const rows = await db.teamMember.findMany({ where: { userId }, include: { team: { include: { _count: { select: { members: true } } } } }, orderBy: { joinedAt: "asc" } });
  const now = new Date();
  const invites = await db.teamInvite.findMany({ where: { invitedUserId: userId, revokedAt: null, expiresAt: { gt: now }, uses: 0 }, include: { team: { select: { id: true, name: true, tag: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
  const mine = new Set(rows.map((r) => r.teamId));
  return {
    teams: rows.map((r) => ({ id: r.team.id, name: r.team.name, tag: r.team.tag, role: r.role, members: r.team._count.members, hidden: !!r.team.hiddenByAdminAt })),
    invites: invites.filter((i) => !mine.has(i.teamId)).map((i) => ({ id: i.id, team: { name: i.team.name, tag: i.team.tag }, expiresAt: i.expiresAt.toISOString() })),
  };
}

export async function createTeam(userId: string, input: unknown) {
  const d = parse(TEAM_SCHEMA, input);
  const rl = await rateLimit(`team-create:${userId}`, 5, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many teams created. Try again later.", "rate_limited");
  if ((await db.teamMember.count({ where: { userId } })) >= LIMITS.teamsPerUser) throw new HttpError(409, `You can be in up to ${LIMITS.teamsPerUser} teams.`, "limit");
  const t = await db.team.create({ data: { name: cleanLine(d.name, 40), tag: d.tag ? d.tag : null, createdById: userId, members: { create: { userId, role: "OWNER" } } } });
  return { id: t.id };
}

export async function updateTeam(userId: string, teamId: string, input: unknown) {
  const m = await membership(userId, teamId);
  need(m, "CAPTAIN");
  const d = parse(TEAM_PATCH, input);
  await db.team.update({ where: { id: teamId }, data: { ...(d.name ? { name: cleanLine(d.name, 40) } : {}), ...(d.tag !== undefined ? { tag: d.tag || null } : {}), ...(d.favoriteMaps ? { favoriteMaps: [...new Set(d.favoriteMaps)] } : {}) } });
  return getTeam(userId, teamId);
}

export async function deleteTeam(userId: string, teamId: string) {
  const m = await membership(userId, teamId);
  need(m, "OWNER");
  await db.team.delete({ where: { id: teamId } });
}

type Stats = { played: number; wins: number; losses: number; draws: number; winRate: number | null; roundDiff: number; perMap: { map: string; played: number; wins: number; losses: number; draws: number }[] };

/** Win/loss/draw totals by map. Pure; used for both team-entered results and members' self-recorded matches. */
export function teamStats(rows: { map: string; won: number; lost: number }[]): Stats {
  const per = new Map<string, { map: string; played: number; wins: number; losses: number; draws: number }>();
  let wins = 0, losses = 0, draws = 0, diff = 0;
  for (const r of rows) {
    const p = per.get(r.map) ?? { map: r.map, played: 0, wins: 0, losses: 0, draws: 0 };
    p.played++;
    if (r.won > r.lost) { wins++; p.wins++; } else if (r.won < r.lost) { losses++; p.losses++; } else { draws++; p.draws++; }
    diff += r.won - r.lost;
    per.set(r.map, p);
  }
  const played = rows.length;
  return { played, wins, losses, draws, winRate: played ? Math.round((wins / played) * 100) : null, roundDiff: diff, perMap: [...per.values()].sort((a, b) => b.played - a.played || a.map.localeCompare(b.map)) };
}

/** Full private dashboard for a member. */
export async function getTeam(userId: string, teamId: string) {
  const me = await membership(userId, teamId);
  const captain = ROLE_RANK[me.role as TeamRole] >= ROLE_RANK.CAPTAIN;
  const since = new Date(Date.now() - 30 * 86400_000);
  const [team, members, notes, events, matches, links, shares, boards, invites] = await Promise.all([
    db.team.findUniqueOrThrow({ where: { id: teamId } }),
    db.teamMember.findMany({ where: { teamId }, orderBy: [{ joinedAt: "asc" }] }),
    db.teamNote.findMany({ where: { teamId }, orderBy: { updatedAt: "desc" }, take: LIMITS.notes }),
    db.teamEvent.findMany({ where: { teamId, startsAt: { gte: since } }, orderBy: { startsAt: "asc" }, take: 200 }),
    db.teamMatch.findMany({ where: { teamId }, orderBy: { playedAt: "desc" }, take: LIMITS.matches }),
    db.teamMatchLink.findMany({ where: { teamId }, take: LIMITS.matches }),
    db.teamConfigShare.findMany({ where: { teamId }, orderBy: { createdAt: "desc" }, take: LIMITS.configs }),
    db.teamBoard.findMany({ where: { teamId }, orderBy: { updatedAt: "desc" }, take: LIMITS.boards, select: { id: true, name: true, map: true, updatedAt: true } }),
    captain ? db.teamInvite.findMany({ where: { teamId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: LIMITS.pendingInvites }) : Promise.resolve([]),
  ]);
  const records = links.length ? await db.matchRecord.findMany({ where: { id: { in: links.map((l) => l.matchRecordId) } } }) : [];
  const recById = new Map(records.map((r) => [r.id, r]));
  // A linked match only counts while its author is still a member and the record still exists.
  const memberIds = new Set(members.map((m) => m.userId));
  const linked = links.map((l) => ({ l, r: recById.get(l.matchRecordId) })).filter((x) => x.r && memberIds.has(x.l.userId) && x.r.userId === x.l.userId);
  const configs = shares.length ? await db.savedConfig.findMany({ where: { id: { in: shares.map((s) => s.configId) } }, select: { id: true, userId: true, name: true, tool: true, version: true, updatedAt: true } }) : [];
  const cfgById = new Map(configs.map((c) => [c.id, c]));
  const userIds = new Set<string>([...members.map((m) => m.userId), ...invites.flatMap((i) => (i.invitedUserId ? [i.invitedUserId] : []))]);
  const users = await db.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, personaName: true, avatarUrl: true } });
  const u = new Map(users.map((x) => [x.id, x]));
  const name = (id: string | null | undefined) => (id ? u.get(id)?.personaName ?? "Former member" : "Former member");

  return {
    team: { id: team.id, name: team.name, tag: team.tag, favoriteMaps: team.favoriteMaps, hidden: !!team.hiddenByAdminAt, hiddenReason: team.hiddenReason, createdAt: team.createdAt.toISOString() },
    me: { userId, role: me.role, memberId: me.id },
    members: members.map((m) => ({ id: m.id, personaName: name(m.userId), avatarUrl: u.get(m.userId)?.avatarUrl ?? null, role: m.role, joinedAt: m.joinedAt.toISOString(), isMe: m.userId === userId })),
    invites: invites.map((i) => ({ id: i.id, kind: i.tokenHash ? "link" : "user", invited: i.invitedUserId ? name(i.invitedUserId) : null, expiresAt: i.expiresAt.toISOString(), uses: i.uses, maxUses: i.maxUses })),
    notes: notes.map((n) => ({ id: n.id, title: n.title, body: n.body, author: name(n.authorId), mine: n.authorId === userId, updatedAt: n.updatedAt.toISOString() })),
    events: events.map((e) => ({ id: e.id, kind: e.kind, title: e.title, startsAt: e.startsAt.toISOString(), timezone: e.timezone, durationMin: e.durationMin, opponent: e.opponent, notes: e.notes })),
    matches: matches.map((m) => ({ id: m.id, playedAt: m.playedAt.toISOString(), map: m.map, opponent: m.opponent, roundsWon: m.roundsWon, roundsLost: m.roundsLost, notes: m.notes, enteredBy: name(m.enteredById) })),
    linkedMatches: linked.map(({ l, r }) => ({ id: l.id, recordId: l.matchRecordId, playedAt: r!.playedAt.toISOString(), map: r!.map, roundsWon: r!.roundsWon, roundsLost: r!.roundsLost, player: name(l.userId), mine: l.userId === userId })),
    stats: {
      team: teamStats(matches.map((m) => ({ map: m.map, won: m.roundsWon, lost: m.roundsLost }))),
      members: teamStats(linked.map(({ r }) => ({ map: r!.map, won: r!.roundsWon, lost: r!.roundsLost }))),
    },
    configs: shares.flatMap((s) => {
      const c = cfgById.get(s.configId);
      return c && memberIds.has(c.userId) ? [{ id: s.id, name: c.name, tool: c.tool, version: c.version, sharedBy: name(s.userId), mine: s.userId === userId, updatedAt: c.updatedAt.toISOString() }] : [];
    }),
    boards: boards.map((b) => ({ id: b.id, name: b.name, map: b.map, updatedAt: b.updatedAt.toISOString() })),
  };
}

/* ───────────────────────────── Members & invites ───────────────────────────── */

export const MEMBER_ACTION = z.discriminatedUnion("action", [
  z.object({ action: z.literal("invite_link"), days: z.number().int().min(1).max(30).default(7), maxUses: z.number().int().min(1).max(20).default(1) }).strict(),
  z.object({ action: z.literal("invite_user"), who: z.string().trim().min(2).max(64) }).strict(),
  z.object({ action: z.literal("revoke_invite"), inviteId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("promote"), memberId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("demote"), memberId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("remove"), memberId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("transfer"), memberId: z.string().max(40) }).strict(),
  z.object({ action: z.literal("leave") }).strict(),
]);

export async function memberAction(userId: string, teamId: string, input: unknown) {
  const me = await membership(userId, teamId);
  const a = parse(MEMBER_ACTION, input);
  const target = async (memberId: string) => {
    const t = await db.teamMember.findFirst({ where: { id: memberId, teamId } });
    if (!t) throw itemNotFound();
    return t;
  };
  switch (a.action) {
    case "invite_link": {
      need(me, "CAPTAIN");
      await inviteBudget(userId, teamId);
      const token = randomToken(24);
      await db.teamInvite.create({ data: { teamId, tokenHash: sha256(token), createdById: userId, expiresAt: new Date(Date.now() + a.days * 86400_000), maxUses: a.maxUses } });
      return { url: `${env.origin}/teams/join?token=${encodeURIComponent(token)}`, token };
    }
    case "invite_user": {
      need(me, "CAPTAIN");
      await inviteBudget(userId, teamId);
      const who = a.who.trim();
      const users = /^7656119\d{10}$/.test(who)
        ? await db.user.findMany({ where: { steamId: who, state: "ACTIVE" }, select: { id: true } })
        : await db.user.findMany({ where: { personaName: { equals: who, mode: "insensitive" }, state: "ACTIVE" }, select: { id: true }, take: 2 });
      // Not found and blocked look the same, so a block is never disclosed.
      if (users.length === 0 || (users.length === 1 && await isBlockedEitherWay(userId, users[0].id))) throw new HttpError(404, "No registered player found. Ask them to sign in once, or use their SteamID64.", "not_found");
      if (users.length > 1) throw new HttpError(409, "Several players use that name. Invite them by SteamID64 instead.", "ambiguous");
      const invitee = users[0].id;
      if (await db.teamMember.findUnique({ where: { teamId_userId: { teamId, userId: invitee } } })) throw new HttpError(409, "That player is already in the team.", "conflict");
      if (await db.teamInvite.findFirst({ where: { teamId, invitedUserId: invitee, revokedAt: null, uses: 0, expiresAt: { gt: new Date() } } })) throw new HttpError(409, "That player already has a pending invite.", "conflict");
      await db.teamInvite.create({ data: { teamId, invitedUserId: invitee, createdById: userId, expiresAt: new Date(Date.now() + 14 * 86400_000) } });
      return { ok: true };
    }
    case "revoke_invite": {
      need(me, "CAPTAIN");
      const r = await db.teamInvite.updateMany({ where: { id: a.inviteId, teamId, revokedAt: null }, data: { revokedAt: new Date() } });
      if (!r.count) throw itemNotFound();
      return { ok: true };
    }
    case "promote":
    case "demote": {
      need(me, "OWNER");
      const t = await target(a.memberId);
      if (t.role === "OWNER") throw new HttpError(400, "Transfer ownership instead.", "validation");
      await db.teamMember.update({ where: { id: t.id }, data: { role: a.action === "promote" ? "CAPTAIN" : "MEMBER" } });
      return { ok: true };
    }
    case "remove": {
      need(me, "CAPTAIN");
      const t = await target(a.memberId);
      if (t.id === me.id) throw new HttpError(400, "Use leave to leave the team.", "validation");
      if (ROLE_RANK[t.role as TeamRole] >= ROLE_RANK[me.role as TeamRole]) throw new HttpError(403, "You can only remove members below your own role.", "forbidden");
      await removeMember(teamId, t.userId);
      return { ok: true };
    }
    case "transfer": {
      need(me, "OWNER");
      const t = await target(a.memberId);
      if (t.id === me.id) throw new HttpError(400, "You already own this team.", "validation");
      await db.$transaction([
        db.teamMember.update({ where: { id: t.id }, data: { role: "OWNER" } }),
        db.teamMember.update({ where: { id: me.id }, data: { role: "CAPTAIN" } }),
      ]);
      return { ok: true };
    }
    case "leave": {
      if (me.role === "OWNER") {
        const others = await db.teamMember.count({ where: { teamId, NOT: { id: me.id } } });
        if (others > 0) throw new HttpError(409, "Transfer ownership to another member before leaving, or delete the team.", "owner_must_transfer");
        await db.team.delete({ where: { id: teamId } });
        return { ok: true, deleted: true };
      }
      await removeMember(teamId, userId);
      return { ok: true };
    }
  }
}

/** Removing a member also withdraws what they shared: their linked matches and shared configs stop being visible to the team. */
async function removeMember(teamId: string, userId: string) {
  await db.$transaction([
    db.teamMember.deleteMany({ where: { teamId, userId } }),
    db.teamMatchLink.deleteMany({ where: { teamId, userId } }),
    db.teamConfigShare.deleteMany({ where: { teamId, userId } }),
  ]);
}

async function inviteBudget(userId: string, teamId: string) {
  const rl = await rateLimit(`team-invite:${userId}`, 30, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many invites. Try again later.", "rate_limited");
  const [members, pending] = await Promise.all([
    db.teamMember.count({ where: { teamId } }),
    db.teamInvite.count({ where: { teamId, revokedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  if (members >= LIMITS.membersPerTeam) throw new HttpError(409, `A team can have up to ${LIMITS.membersPerTeam} members.`, "limit");
  if (pending >= LIMITS.pendingInvites) throw new HttpError(409, "Too many open invites. Revoke some first.", "limit");
}

async function addMember(teamId: string, userId: string) {
  if ((await db.teamMember.count({ where: { userId } })) >= LIMITS.teamsPerUser) throw new HttpError(409, `You can be in up to ${LIMITS.teamsPerUser} teams.`, "limit");
  if ((await db.teamMember.count({ where: { teamId } })) >= LIMITS.membersPerTeam) throw new HttpError(409, "This team is full.", "team_full");
  await db.teamMember.create({ data: { teamId, userId, role: "MEMBER" } });
}

/** What an invite-link holder may see before joining: the team name only. */
export async function previewInvite(token: string) {
  const inv = token && token.length <= 100 ? await db.teamInvite.findUnique({ where: { tokenHash: sha256(token) }, include: { team: { select: { name: true, tag: true } } } }) : null;
  if (!inv || inv.revokedAt) return { status: "invalid" as const };
  if (inv.expiresAt <= new Date()) return { status: "expired" as const };
  if (inv.uses >= inv.maxUses) return { status: "used" as const };
  return { status: "ok" as const, team: { name: inv.team.name, tag: inv.team.tag }, expiresAt: inv.expiresAt.toISOString() };
}

export async function joinWithToken(userId: string, token: string) {
  const rl = await rateLimit(`team-join:${userId}`, 20, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many attempts. Try again later.", "rate_limited");
  const inv = token && token.length <= 100 ? await db.teamInvite.findUnique({ where: { tokenHash: sha256(token) } }) : null;
  if (!inv || inv.revokedAt || !inv.tokenHash) throw new HttpError(404, "This invite link is not valid.", "invalid_invite");
  if (inv.expiresAt <= new Date()) throw new HttpError(410, "This invite link has expired. Ask the team for a new one.", "invite_expired");
  if (await db.teamMember.findUnique({ where: { teamId_userId: { teamId: inv.teamId, userId } } })) return { teamId: inv.teamId, already: true };
  if (inv.uses >= inv.maxUses) throw new HttpError(410, "This invite link has already been used.", "invite_used");
  const claimed = await db.teamInvite.updateMany({ where: { id: inv.id, uses: { lt: inv.maxUses }, revokedAt: null, expiresAt: { gt: new Date() } }, data: { uses: { increment: 1 } } });
  if (!claimed.count) throw new HttpError(410, "This invite link has already been used.", "invite_used");
  try { await addMember(inv.teamId, userId); } catch (e) {
    await db.teamInvite.update({ where: { id: inv.id }, data: { uses: { decrement: 1 } } });
    throw e;
  }
  return { teamId: inv.teamId, already: false };
}

export async function respondInvite(userId: string, inviteId: string, accept: boolean) {
  const inv = await db.teamInvite.findFirst({ where: { id: inviteId, invitedUserId: userId, revokedAt: null, uses: 0 } });
  if (!inv) throw new HttpError(404, "Invite not found.", "not_found");
  if (inv.expiresAt <= new Date()) throw new HttpError(410, "This invite has expired.", "invite_expired");
  if (!accept) { await db.teamInvite.update({ where: { id: inv.id }, data: { revokedAt: new Date() } }); return { ok: true }; }
  const claimed = await db.teamInvite.updateMany({ where: { id: inv.id, uses: 0 }, data: { uses: 1 } });
  if (!claimed.count) throw new HttpError(410, "This invite was already used.", "invite_used");
  if (!(await db.teamMember.findUnique({ where: { teamId_userId: { teamId: inv.teamId, userId } } }))) await addMember(inv.teamId, userId);
  return { ok: true, teamId: inv.teamId };
}

/* ───────────────────────────── Sub-resources ───────────────────────────── */

export const KINDS = ["notes", "events", "matches", "configs", "boards"] as const;
export type Kind = (typeof KINDS)[number];

export function kindOf(k: string): Kind {
  if (!(KINDS as readonly string[]).includes(k)) throw new HttpError(404, "Not found.", "not_found");
  return k as Kind;
}

const NOTE = z.object({ title: z.string().trim().min(1).max(100), body: z.string().max(LIMITS.noteBody) }).strict();
const EVENT = z.object({
  kind: z.enum(["TRAINING", "MATCH"]), title: z.string().trim().min(1).max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), timezone: z.string().refine(validTimeZone, "unknown time zone"),
  durationMin: z.number().int().min(15).max(720).default(60), opponent: z.string().trim().max(60).optional().nullable(), notes: z.string().max(500).optional().nullable(),
}).strict();
const TEAM_MATCH = z.object({
  type: z.literal("team"), playedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), map: z.string().refine((m) => MAP_SLUGS.includes(m), "unknown map"),
  opponent: z.string().trim().min(1).max(60), roundsWon: z.number().int().min(0).max(60), roundsLost: z.number().int().min(0).max(60), notes: z.string().max(500).optional().nullable(),
}).strict();
const LINK_MATCH = z.object({ type: z.literal("link"), matchRecordId: z.string().max(40) }).strict();
const CONFIG_LINK = z.object({ configId: z.string().max(40) }).strict();
const BOARD_CREATE = z.object({ name: z.string().trim().min(1).max(60), map: z.string().refine((m) => MAP_SLUGS.includes(m), "unknown map") }).strict();

export const BOARD_W = 600, BOARD_H = 660;
export const BOARD_DATA = z.object({
  markers: z.array(z.object({ n: z.number().int().min(1).max(99), x: z.number().min(0).max(BOARD_W), y: z.number().min(0).max(BOARD_H), side: z.enum(["T", "CT", "UTIL"]) }).strict()).max(60),
  texts: z.array(z.object({ x: z.number().min(0).max(BOARD_W), y: z.number().min(0).max(BOARD_H), text: z.string().max(60) }).strict()).max(30),
}).strict();
const BOARD_PATCH = z.object({ name: z.string().trim().min(1).max(60).optional(), data: BOARD_DATA.optional() }).strict();

const NOTE_PATCH = NOTE.partial().strict();

async function cap(count: Promise<number>, max: number, what: string) {
  if ((await count) >= max) throw new HttpError(409, `A team can keep up to ${max} ${what}.`, "limit");
}

export async function createItem(userId: string, teamId: string, kind: Kind, input: unknown) {
  const me = await membership(userId, teamId);
  const rl = await rateLimit(`team-write:${userId}`, 120, 600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Slow down a little.", "rate_limited");
  switch (kind) {
    case "notes": {
      const d = parse(NOTE, input);
      await cap(db.teamNote.count({ where: { teamId } }), LIMITS.notes, "notes");
      const n = await db.teamNote.create({ data: { teamId, authorId: userId, title: cleanLine(d.title, 100), body: cleanText(d.body, LIMITS.noteBody) } });
      return { id: n.id };
    }
    case "events": {
      need(me, "CAPTAIN");
      const d = parse(EVENT, input);
      const startsAt = zonedToUtc(d.date, d.time, d.timezone);
      if (!startsAt) throw new HttpError(400, "date/time: not a valid time.", "validation");
      await cap(db.teamEvent.count({ where: { teamId } }), LIMITS.events, "events");
      const e = await db.teamEvent.create({ data: { teamId, kind: d.kind, title: cleanLine(d.title, 80), startsAt, timezone: d.timezone, durationMin: d.durationMin, opponent: d.opponent ? cleanLine(d.opponent, 60) : null, notes: d.notes ? cleanText(d.notes, 500) : null, createdById: userId } });
      return { id: e.id };
    }
    case "matches": {
      const raw = input as { type?: unknown };
      if (raw?.type === "link") {
        const d = parse(LINK_MATCH, input);
        // Only the member's own recorded match can be tagged.
        const rec = await db.matchRecord.findFirst({ where: { id: d.matchRecordId, userId } });
        if (!rec) throw itemNotFound();
        await cap(db.teamMatchLink.count({ where: { teamId } }), LIMITS.matches, "linked matches");
        const l = await db.teamMatchLink.upsert({ where: { teamId_matchRecordId: { teamId, matchRecordId: rec.id } }, create: { teamId, matchRecordId: rec.id, userId }, update: {} });
        return { id: l.id };
      }
      need(me, "CAPTAIN");
      const d = parse(TEAM_MATCH, input);
      await cap(db.teamMatch.count({ where: { teamId } }), LIMITS.matches, "match results");
      const m = await db.teamMatch.create({ data: { teamId, playedAt: new Date(`${d.playedAt}T12:00:00Z`), map: d.map, opponent: cleanLine(d.opponent, 60), roundsWon: d.roundsWon, roundsLost: d.roundsLost, notes: d.notes ? cleanText(d.notes, 500) : null, enteredById: userId } });
      return { id: m.id };
    }
    case "configs": {
      const d = parse(CONFIG_LINK, input);
      const c = await db.savedConfig.findFirst({ where: { id: d.configId, userId } });
      if (!c) throw itemNotFound();
      await cap(db.teamConfigShare.count({ where: { teamId } }), LIMITS.configs, "shared configs");
      const s = await db.teamConfigShare.upsert({ where: { teamId_configId: { teamId, configId: c.id } }, create: { teamId, configId: c.id, userId }, update: {} });
      return { id: s.id };
    }
    case "boards": {
      const d = parse(BOARD_CREATE, input);
      await cap(db.teamBoard.count({ where: { teamId } }), LIMITS.boards, "boards");
      const b = await db.teamBoard.create({ data: { teamId, name: cleanLine(d.name, 60), map: d.map, data: { markers: [], texts: [] }, updatedById: userId } });
      return { id: b.id };
    }
  }
}

/** Reads one item (configs: the shared config's text, read-only; boards: the board JSON). */
export async function getItem(userId: string, teamId: string, kind: Kind, id: string) {
  await membership(userId, teamId);
  if (kind === "configs") {
    const s = await db.teamConfigShare.findFirst({ where: { id, teamId } });
    if (!s) throw itemNotFound();
    const [c, stillMember] = await Promise.all([
      db.savedConfig.findUnique({ where: { id: s.configId } }),
      db.teamMember.findUnique({ where: { teamId_userId: { teamId, userId: s.userId } } }),
    ]);
    if (!c || !stillMember || c.userId !== s.userId) throw itemNotFound();
    const text = configText(c.data);
    return { id: s.id, name: c.name, tool: c.tool, version: c.version, text, textual: isTextConfig(c.data), compat: isTextConfig(c.data) ? compatibility(text) : null, readOnly: true };
  }
  if (kind === "boards") {
    const b = await db.teamBoard.findFirst({ where: { id, teamId } });
    if (!b) throw itemNotFound();
    const d = BOARD_DATA.safeParse(b.data);
    return { id: b.id, name: b.name, map: b.map, data: d.success ? d.data : { markers: [], texts: [] }, updatedAt: b.updatedAt.toISOString() };
  }
  if (kind === "notes") {
    const n = await db.teamNote.findFirst({ where: { id, teamId } });
    if (!n) throw itemNotFound();
    return { id: n.id, title: n.title, body: n.body, updatedAt: n.updatedAt.toISOString() };
  }
  if (kind === "events") {
    const e = await db.teamEvent.findFirst({ where: { id, teamId } });
    if (!e) throw itemNotFound();
    return { id: e.id, kind: e.kind, title: e.title, startsAt: e.startsAt.toISOString(), timezone: e.timezone };
  }
  const m = await db.teamMatch.findFirst({ where: { id, teamId } });
  if (!m) throw itemNotFound();
  return { id: m.id, map: m.map, opponent: m.opponent, roundsWon: m.roundsWon, roundsLost: m.roundsLost };
}

export async function updateItem(userId: string, teamId: string, kind: Kind, id: string, input: unknown) {
  const me = await membership(userId, teamId);
  const rl = await rateLimit(`team-write:${userId}`, 120, 600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Slow down a little.", "rate_limited");
  if (kind === "notes") {
    const n = await db.teamNote.findFirst({ where: { id, teamId } });
    if (!n) throw itemNotFound();
    if (n.authorId !== userId) need(me, "CAPTAIN");
    const d = parse(NOTE_PATCH, input);
    await db.teamNote.update({ where: { id }, data: { ...(d.title ? { title: cleanLine(d.title, 100) } : {}), ...(d.body !== undefined ? { body: cleanText(d.body, LIMITS.noteBody) } : {}) } });
    return { ok: true };
  }
  if (kind === "boards") {
    const b = await db.teamBoard.findFirst({ where: { id, teamId } });
    if (!b) throw itemNotFound();
    const d = parse(BOARD_PATCH, input);
    const data = d.data ? { markers: d.data.markers, texts: d.data.texts.map((t) => ({ ...t, text: cleanLine(t.text, 60) })) } : undefined;
    await db.teamBoard.update({ where: { id }, data: { ...(d.name ? { name: cleanLine(d.name, 60) } : {}), ...(data ? { data: data as Prisma.InputJsonValue } : {}), updatedById: userId } });
    return { ok: true };
  }
  throw new HttpError(405, "This item cannot be edited; delete and add it again.", "method_not_allowed");
}

export async function deleteItem(userId: string, teamId: string, kind: Kind, id: string) {
  const me = await membership(userId, teamId);
  const captain = ROLE_RANK[me.role as TeamRole] >= ROLE_RANK.CAPTAIN;
  const owns = (authorId: string | null) => authorId === userId || captain;
  let ok = false;
  switch (kind) {
    case "notes": { const n = await db.teamNote.findFirst({ where: { id, teamId } }); if (n) { if (!owns(n.authorId)) need(me, "CAPTAIN"); ok = !!(await db.teamNote.deleteMany({ where: { id, teamId } })).count; } break; }
    case "events": { const e = await db.teamEvent.findFirst({ where: { id, teamId } }); if (e) { need(me, "CAPTAIN"); ok = !!(await db.teamEvent.deleteMany({ where: { id, teamId } })).count; } break; }
    case "matches": {
      const m = await db.teamMatch.findFirst({ where: { id, teamId } });
      if (m) { need(me, "CAPTAIN"); ok = !!(await db.teamMatch.deleteMany({ where: { id, teamId } })).count; break; }
      const l = await db.teamMatchLink.findFirst({ where: { id, teamId } });
      if (l) { if (!owns(l.userId)) need(me, "CAPTAIN"); ok = !!(await db.teamMatchLink.deleteMany({ where: { id, teamId } })).count; }
      break;
    }
    case "configs": { const s = await db.teamConfigShare.findFirst({ where: { id, teamId } }); if (s) { if (!owns(s.userId)) need(me, "CAPTAIN"); ok = !!(await db.teamConfigShare.deleteMany({ where: { id, teamId } })).count; } break; }
    case "boards": { const b = await db.teamBoard.findFirst({ where: { id, teamId } }); if (b) { need(me, "CAPTAIN"); ok = !!(await db.teamBoard.deleteMany({ where: { id, teamId } })).count; } break; }
  }
  if (!ok) throw itemNotFound();
  return { ok: true };
}
