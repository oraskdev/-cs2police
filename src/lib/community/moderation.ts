/**
 * Reports from users about Team Finder listings, contact requests, teams and tournaments go into the existing
 * abuse queue (AbuseReport) so staff work them in /admin/abuse. Staff can hide a listing, team or tournament.
 */
import type { Prisma, User } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/session";
import { cleanText } from "./text";

export const COMMUNITY_ABUSE_TYPES = ["team_finder", "team", "tournament"] as const;
export const COMMUNITY_TYPE_LABEL: Record<string, string> = { team_finder: "Team Finder", team: "Team", tournament: "Tournament" };

export const REPORT_SCHEMA = z.object({
  kind: z.enum(["listing", "contact", "team", "tournament"]),
  id: z.string().min(1).max(40),
  reason: z.enum(["spam", "harassment", "cheating_or_boosting", "scam", "inappropriate", "other"]),
  message: z.string().max(1000).default(""),
}).strict();

export async function reportCommunity(user: Pick<User, "id" | "role">, input: unknown) {
  const p = REPORT_SCHEMA.safeParse(input);
  if (!p.success) throw new HttpError(400, p.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  const d = p.data;
  const rl = await rateLimit(`community-report:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many reports. Try again later.", "rate_limited");
  const notFound = () => new HttpError(404, "Not found.", "not_found");
  let subjectType: string;
  let context = "";
  switch (d.kind) {
    case "listing": {
      const l = await db.teamFinderListing.findUnique({ where: { id: d.id } });
      if (!l || l.userId === user.id || l.visibility === "HIDDEN") throw notFound();
      subjectType = "team_finder";
      break;
    }
    case "contact": {
      // Only the recipient can report a message they received; the text is attached so staff can read it.
      const r = await db.teamContactRequest.findFirst({ where: { id: d.id, toUserId: user.id } });
      if (!r) throw notFound();
      subjectType = "team_finder";
      context = `\n\nReported contact request message:\n${r.message}`;
      break;
    }
    case "team": {
      const m = await db.teamMember.findUnique({ where: { teamId_userId: { teamId: d.id, userId: user.id } } });
      if (!m) throw notFound();
      subjectType = "team";
      break;
    }
    case "tournament": {
      const t = await db.tournament.findUnique({ where: { id: d.id }, include: { entries: { select: { userId: true, teamId: true } } } });
      if (!t) throw notFound();
      const teamIds = t.entries.flatMap((e) => (e.teamId ? [e.teamId] : []));
      const member = teamIds.length ? await db.teamMember.count({ where: { userId: user.id, teamId: { in: teamIds } } }) : 0;
      const canSee = (t.visibility === "PUBLIC" && !t.hiddenByAdminAt) || t.organizerId === user.id || t.entries.some((e) => e.userId === user.id) || member > 0;
      if (!canSee) throw notFound();
      subjectType = "tournament";
      break;
    }
  }
  const message = cleanText(`Reason: ${d.reason.replace(/_/g, " ")}\n\n${d.message || "(no details given)"}${context}`, 4000);
  const r = await db.abuseReport.create({ data: { reporterUserId: user.id, subjectType, subjectRef: `${d.kind}:${d.id}`, message } });
  return { reference: r.id.slice(-8).toUpperCase() };
}

/** Parses "listing:<id>" style references written by reportCommunity. */
export function parseCommunityRef(ref: string | null): { kind: "listing" | "contact" | "team" | "tournament"; id: string } | null {
  const m = /^(listing|contact|team|tournament):([a-z0-9]{10,40})$/.exec(ref ?? "");
  return m ? { kind: m[1] as "listing", id: m[2] } : null;
}

/** What staff see next to a community report: metadata only, never a team's private notes or boards. */
export async function communitySubject(ref: string | null) {
  const p = parseCommunityRef(ref);
  if (!p) return null;
  if (p.kind === "listing" || p.kind === "contact") {
    const listing = p.kind === "listing"
      ? await db.teamFinderListing.findUnique({ where: { id: p.id } })
      : await db.teamContactRequest.findUnique({ where: { id: p.id } }).then((r) => (r ? db.teamFinderListing.findUnique({ where: { userId: r.fromUserId } }) : null));
    const contact = p.kind === "contact" ? await db.teamContactRequest.findUnique({ where: { id: p.id } }) : null;
    const userId = contact ? contact.fromUserId : listing?.userId;
    const user = userId ? await db.user.findUnique({ where: { id: userId }, select: { id: true, personaName: true, steamId: true } }) : null;
    return { kind: p.kind, id: p.id, listingId: listing?.id ?? null, hidden: !!listing?.hiddenByAdminAt, hiddenReason: listing?.hiddenReason ?? null, about: listing?.about ?? null, user, exists: !!(listing || contact) };
  }
  if (p.kind === "team") {
    const t = await db.team.findUnique({ where: { id: p.id }, include: { members: { where: { role: "OWNER" } }, _count: { select: { members: true } } } });
    if (!t) return { kind: p.kind, id: p.id, exists: false };
    const owner = t.members[0] ? await db.user.findUnique({ where: { id: t.members[0].userId }, select: { id: true, personaName: true, steamId: true } }) : null;
    return { kind: p.kind, id: p.id, exists: true, name: t.name, tag: t.tag, members: t._count.members, hidden: !!t.hiddenByAdminAt, hiddenReason: t.hiddenReason, user: owner };
  }
  const t = await db.tournament.findUnique({ where: { id: p.id }, include: { _count: { select: { entries: true } } } });
  if (!t) return { kind: p.kind, id: p.id, exists: false };
  const organizer = await db.user.findUnique({ where: { id: t.organizerId }, select: { id: true, personaName: true, steamId: true } });
  return { kind: p.kind, id: p.id, exists: true, name: t.name, status: t.status, visibility: t.visibility, entries: t._count.entries, hidden: !!t.hiddenByAdminAt, hiddenReason: t.hiddenReason, user: organizer };
}

/** Staff moderation: hide or restore a listing, team or tournament. Hidden items disappear from search and public pages. */
export async function setCommunityHidden(kind: "listing" | "team" | "tournament", id: string, hidden: boolean, reason: string) {
  const data = { hiddenByAdminAt: hidden ? new Date() : null, hiddenReason: hidden ? reason.slice(0, 500) : null };
  let before: { hiddenByAdminAt: Date | null } | null;
  if (kind === "listing") { before = await db.teamFinderListing.findUnique({ where: { id }, select: { hiddenByAdminAt: true } }); if (before) await db.teamFinderListing.update({ where: { id }, data }); }
  else if (kind === "team") { before = await db.team.findUnique({ where: { id }, select: { hiddenByAdminAt: true } }); if (before) await db.team.update({ where: { id }, data }); }
  else { before = await db.tournament.findUnique({ where: { id }, select: { hiddenByAdminAt: true } }); if (before) await db.tournament.update({ where: { id }, data }); }
  if (!before) throw new HttpError(404, "Not found.", "not_found");
  return { before: { hidden: !!before.hiddenByAdminAt }, after: { hidden } };
}

/* ───────────────────────────── Account export & deletion ───────────────────────────── */

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export async function exportCommunity(userId: string) {
  const [listing, sent, received, blocks, memberships, notes, organized, entries] = await Promise.all([
    db.teamFinderListing.findUnique({ where: { userId } }),
    db.teamContactRequest.findMany({ where: { fromUserId: userId }, orderBy: { createdAt: "asc" } }),
    db.teamContactRequest.findMany({ where: { toUserId: userId }, orderBy: { createdAt: "asc" } }),
    db.communityBlock.findMany({ where: { blockerId: userId }, orderBy: { createdAt: "asc" } }),
    db.teamMember.findMany({ where: { userId }, include: { team: { select: { name: true, tag: true } } } }),
    db.teamNote.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" } }),
    db.tournament.findMany({ where: { organizerId: userId }, orderBy: { createdAt: "asc" } }),
    db.tournamentEntry.findMany({ where: { userId }, include: { tournament: { select: { name: true } } } }),
  ]);
  const blockedNames = await db.user.findMany({ where: { id: { in: blocks.map((b) => b.blockedId) } }, select: { id: true, personaName: true } });
  const bn = new Map(blockedNames.map((u) => [u.id, u.personaName]));
  return {
    teamFinderListing: listing ? {
      visibility: listing.visibility, region: listing.region, languages: listing.languages, skillKind: listing.skillKind, skillValue: listing.skillValue,
      maps: listing.maps, roles: listing.roles, availability: listing.availability, timezone: listing.timezone, goal: listing.goal, lookingFor: listing.lookingFor,
      about: listing.about, discordHandle: listing.discordHandle, hiddenByStaff: !!listing.hiddenByAdminAt, createdAt: iso(listing.createdAt), updatedAt: iso(listing.updatedAt),
    } : null,
    contactRequestsSent: sent.map((r) => ({ message: r.message, status: r.status, revealedToYou: r.status === "ACCEPTED" ? r.revealed : null, createdAt: iso(r.createdAt), respondedAt: iso(r.respondedAt) })),
    contactRequestsReceived: received.map((r) => ({ message: r.message, status: r.status, youShared: r.revealed, createdAt: iso(r.createdAt), respondedAt: iso(r.respondedAt) })),
    blockedPlayers: blocks.map((b) => ({ personaName: bn.get(b.blockedId) ?? null, createdAt: iso(b.createdAt) })),
    teams: memberships.map((m) => ({ team: m.team.name, tag: m.team.tag, role: m.role, joinedAt: iso(m.joinedAt) })),
    teamNotesWritten: notes.map((n) => ({ title: n.title, body: n.body, createdAt: iso(n.createdAt), updatedAt: iso(n.updatedAt) })),
    tournamentsOrganized: organized.map((t) => ({ name: t.name, format: t.format, status: t.status, visibility: t.visibility, createdAt: iso(t.createdAt) })),
    tournamentEntries: entries.map((e) => ({ tournament: e.tournament.name, name: e.name, status: e.status })),
  };
}

/**
 * Removes the user's community data inside the account-deletion transaction:
 * listing, contact requests (both directions), blocks, invites, memberships and what they shared with teams.
 * A team they own passes to the longest-serving captain (or member); a team left empty is deleted.
 * Tournaments they organized that have not finished are deleted; finished ones keep their results.
 * Their player entries are renamed "Deleted player"; team notes they wrote stay with the team without an author.
 */
export async function eraseCommunity(tx: Prisma.TransactionClient, userId: string) {
  await tx.teamFinderListing.deleteMany({ where: { userId } });
  await tx.teamContactRequest.deleteMany({ where: { OR: [{ fromUserId: userId }, { toUserId: userId }] } });
  await tx.communityBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
  await tx.teamInvite.deleteMany({ where: { invitedUserId: userId } });
  const owned = await tx.teamMember.findMany({ where: { userId, role: "OWNER" } });
  for (const o of owned) {
    const next = await tx.teamMember.findFirst({ where: { teamId: o.teamId, NOT: { userId } }, orderBy: [{ role: "asc" }, { joinedAt: "asc" }] }); // "CAPTAIN" sorts before "MEMBER"
    if (next) await tx.teamMember.update({ where: { id: next.id }, data: { role: "OWNER" } });
    else await tx.team.delete({ where: { id: o.teamId } });
  }
  await tx.teamMember.deleteMany({ where: { userId } });
  await tx.teamMatchLink.deleteMany({ where: { userId } });
  await tx.teamConfigShare.deleteMany({ where: { userId } });
  await tx.teamNote.updateMany({ where: { authorId: userId }, data: { authorId: null } });
  await tx.tournament.deleteMany({ where: { organizerId: userId, status: { not: "COMPLETED" } } });
  await tx.tournamentEntry.updateMany({ where: { userId, teamId: null }, data: { userId: null, name: "Deleted player" } });
  await tx.tournamentEntry.updateMany({ where: { userId }, data: { userId: null } });
}
