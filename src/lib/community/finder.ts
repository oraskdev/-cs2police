import { Prisma, type TeamFinderListing } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/session";
import { DAYS, GOALS, LANGUAGES, MAP_SLUGS, REGIONS, ROLES, cleanLine, cleanText, stripLinks, validTimeZone } from "./text";

/* ───────────────────────────── Listing ───────────────────────────── */

export const VISIBILITIES = ["HIDDEN", "SIGNED_IN", "PUBLIC"] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const SKILL_KINDS = ["premier", "faceit", "self"] as const;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM");
export const SLOT = z.object({ day: z.number().int().min(0).max(6), from: HHMM, to: HHMM }).strict();

export const LISTING_SCHEMA = z.object({
  visibility: z.enum(VISIBILITIES),
  region: z.enum(REGIONS),
  languages: z.array(z.enum(LANGUAGES)).min(1).max(5),
  skillKind: z.enum(SKILL_KINDS),
  skillValue: z.string().trim().min(1).max(40),
  maps: z.array(z.string().refine((m) => MAP_SLUGS.includes(m), "unknown map")).max(10),
  roles: z.array(z.enum(ROLES)).max(4),
  availability: z.array(SLOT).max(14),
  timezone: z.string().refine(validTimeZone, "unknown time zone"),
  goal: z.enum(GOALS),
  lookingFor: z.enum(["team", "players", "both"]),
  about: z.string().max(600).default(""),
  discordHandle: z.string().trim().max(40).regex(/^$|^[A-Za-z0-9_.]{2,32}(#\d{4})?$/, "must be a Discord username").optional().nullable(),
}).strict();
export type ListingInput = z.infer<typeof LISTING_SCHEMA>;

export type ListingView = {
  id: string; mine: boolean; personaName: string; avatarUrl: string | null;
  region: string; languages: string[]; skill: { kind: string; value: string; label: string }; maps: string[]; roles: string[];
  availability: { day: number; from: string; to: string }[]; timezone: string; goal: string; lookingFor: string; about: string; updatedAt: string;
};

/** How the skill is labelled: only ranks the player typed in themselves exist here, so every value is marked as self-declared. */
export function skillLabel(kind: string, value: string): string {
  if (kind === "premier") return `Premier ${value} (self-declared)`;
  if (kind === "faceit") return `FACEIT ${value} (self-declared)`;
  return `${value} (self-declared skill)`;
}

function slots(raw: unknown): { day: number; from: string; to: string }[] {
  const r = z.array(SLOT).safeParse(raw);
  return r.success ? r.data : [];
}

function view(l: TeamFinderListing, u: { personaName: string; avatarUrl: string | null }, viewerId: string | null): ListingView {
  return {
    id: l.id, mine: l.userId === viewerId, personaName: u.personaName, avatarUrl: u.avatarUrl,
    region: l.region, languages: l.languages, skill: { kind: l.skillKind, value: l.skillValue, label: skillLabel(l.skillKind, l.skillValue) },
    maps: l.maps, roles: l.roles, availability: slots(l.availability), timezone: l.timezone, goal: l.goal, lookingFor: l.lookingFor, about: l.about,
    updatedAt: l.updatedAt.toISOString(),
  };
}

export async function getMyListing(userId: string) {
  const l = await db.teamFinderListing.findUnique({ where: { userId } });
  if (!l) return null;
  return {
    visibility: l.visibility, region: l.region, languages: l.languages, skillKind: l.skillKind, skillValue: l.skillValue, maps: l.maps, roles: l.roles,
    availability: slots(l.availability), timezone: l.timezone, goal: l.goal, lookingFor: l.lookingFor, about: l.about, discordHandle: l.discordHandle,
    hiddenByAdmin: !!l.hiddenByAdminAt, hiddenReason: l.hiddenReason, updatedAt: l.updatedAt.toISOString(),
  };
}

export async function upsertListing(userId: string, input: unknown) {
  const p = LISTING_SCHEMA.safeParse(input);
  if (!p.success) throw new HttpError(400, p.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  const d = p.data;
  for (const s of d.availability) if (s.from >= s.to) throw new HttpError(400, `availability: ${DAYS[s.day]} ${s.from}–${s.to} must end after it starts.`, "validation");
  const about = stripLinks(cleanText(d.about, 600)).text;
  const data = {
    visibility: d.visibility, region: d.region, languages: [...new Set(d.languages)], skillKind: d.skillKind, skillValue: cleanLine(d.skillValue, 40),
    maps: [...new Set(d.maps)], roles: [...new Set(d.roles)], availability: d.availability as Prisma.InputJsonValue, timezone: d.timezone, goal: d.goal,
    lookingFor: d.lookingFor, about, discordHandle: d.discordHandle ? d.discordHandle : null,
  };
  await db.teamFinderListing.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return getMyListing(userId);
}

/** Deleting the listing removes it immediately; pending requests to the user are withdrawn. */
export async function deleteListing(userId: string): Promise<void> {
  await db.$transaction([
    db.teamFinderListing.deleteMany({ where: { userId } }),
    db.teamContactRequest.updateMany({ where: { toUserId: userId, status: "PENDING" }, data: { status: "WITHDRAWN", respondedAt: new Date() } }),
  ]);
}

/* ───────────────────────────── Blocks ───────────────────────────── */

export async function blockedIds(userId: string): Promise<Set<string>> {
  const rows = await db.communityBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
}

export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  return (await db.communityBlock.count({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] } })) > 0;
}

/** Resolves the other user behind a listing or a contact request the actor can see, then blocks them. */
export async function blockUser(userId: string, ref: { listingId?: string; requestId?: string }): Promise<void> {
  let target: string | null = null;
  if (ref.listingId) target = (await db.teamFinderListing.findUnique({ where: { id: ref.listingId }, select: { userId: true } }))?.userId ?? null;
  if (ref.requestId) {
    const r = await db.teamContactRequest.findFirst({ where: { id: ref.requestId, OR: [{ fromUserId: userId }, { toUserId: userId }] } });
    if (r) target = r.fromUserId === userId ? r.toUserId : r.fromUserId;
  }
  if (!target) throw new HttpError(404, "Not found.", "not_found");
  if (target === userId) throw new HttpError(400, "You cannot block yourself.", "validation");
  await db.$transaction([
    db.communityBlock.upsert({ where: { blockerId_blockedId: { blockerId: userId, blockedId: target } }, create: { blockerId: userId, blockedId: target }, update: {} }),
    db.teamContactRequest.updateMany({ where: { status: "PENDING", OR: [{ fromUserId: userId, toUserId: target }, { fromUserId: target, toUserId: userId }] }, data: { status: "DECLINED", respondedAt: new Date() } }),
    // A block also revokes contact details already shared with the blocked user.
    db.teamContactRequest.updateMany({ where: { status: "ACCEPTED", fromUserId: target, toUserId: userId }, data: { status: "DECLINED", revealed: Prisma.DbNull, respondedAt: new Date() } }),
  ]);
}

export async function listBlocks(userId: string) {
  const rows = await db.communityBlock.findMany({ where: { blockerId: userId }, orderBy: { createdAt: "desc" }, take: 200 });
  const users = await db.user.findMany({ where: { id: { in: rows.map((r) => r.blockedId) } }, select: { id: true, personaName: true } });
  const name = new Map(users.map((u) => [u.id, u.personaName]));
  return rows.map((r) => ({ id: r.id, personaName: name.get(r.blockedId) ?? "Unknown user", createdAt: r.createdAt.toISOString() }));
}

export async function unblock(userId: string, blockId: string): Promise<void> {
  const r = await db.communityBlock.deleteMany({ where: { id: blockId, blockerId: userId } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

/* ───────────────────────────── Search ───────────────────────────── */

export const SEARCH_SCHEMA = z.object({
  region: z.enum(REGIONS).optional(),
  language: z.enum(LANGUAGES).optional(),
  map: z.string().refine((m) => MAP_SLUGS.includes(m)).optional(),
  role: z.enum(ROLES).optional(),
  goal: z.enum(GOALS).optional(),
  skillKind: z.enum(SKILL_KINDS).optional(),
  lookingFor: z.enum(["team", "players"]).optional(),
  day: z.coerce.number().int().min(0).max(6).optional(),
  q: z.string().trim().max(60).optional(),
});
export type SearchFilters = z.infer<typeof SEARCH_SCHEMA>;

/** Visibility rule shared by search and contact: hidden and admin-hidden listings are only visible to their owner. */
function visibleTo(l: Pick<TeamFinderListing, "visibility" | "hiddenByAdminAt" | "userId">, viewerId: string | null): boolean {
  if (l.userId === viewerId) return true;
  if (l.hiddenByAdminAt || l.visibility === "HIDDEN") return false;
  return l.visibility === "PUBLIC" || (l.visibility === "SIGNED_IN" && !!viewerId);
}

export async function searchListings(viewerId: string | null, f: SearchFilters, take = 30): Promise<ListingView[]> {
  const where: Prisma.TeamFinderListingWhereInput = {
    hiddenByAdminAt: null,
    visibility: viewerId ? { in: ["PUBLIC", "SIGNED_IN"] } : "PUBLIC",
    ...(f.region ? { region: f.region } : {}),
    ...(f.language ? { languages: { has: f.language } } : {}),
    ...(f.map ? { maps: { has: f.map } } : {}),
    ...(f.role ? { roles: { has: f.role } } : {}),
    ...(f.goal && f.goal !== "both" ? { goal: { in: [f.goal, "both"] } } : {}),
    ...(f.skillKind ? { skillKind: f.skillKind } : {}),
    ...(f.lookingFor ? { lookingFor: { in: [f.lookingFor, "both"] } } : {}),
    ...(f.q ? { OR: [{ about: { contains: f.q, mode: "insensitive" } }, { skillValue: { contains: f.q, mode: "insensitive" } }] } : {}),
  };
  const rows = await db.teamFinderListing.findMany({ where, orderBy: { updatedAt: "desc" }, take: 300 });
  const blocked = viewerId ? await blockedIds(viewerId) : new Set<string>();
  const users = await db.user.findMany({ where: { id: { in: rows.map((r) => r.userId) }, state: "ACTIVE" }, select: { id: true, personaName: true, avatarUrl: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const out: ListingView[] = [];
  for (const l of rows) {
    const u = byId.get(l.userId);
    if (!u || blocked.has(l.userId) || !visibleTo(l, viewerId)) continue;
    if (f.day !== undefined && !slots(l.availability).some((s) => s.day === f.day)) continue;
    out.push(view(l, u, viewerId));
    if (out.length >= take) break;
  }
  return out;
}

/* ───────────────────────────── Contact requests ───────────────────────────── */

export const CONTACT_LIMITS = { perDay: 10, burstPer10Min: 5, sameMessageRecipients: 3, declinedCooldownDays: 30, minLength: 10, maxLength: 500 } as const;

/** Sends a contact request. Links are stripped; per-day caps, burst limits and duplicate suppression apply. */
export async function sendContact(fromUserId: string, listingId: string, rawMessage: string) {
  const l = await db.teamFinderListing.findUnique({ where: { id: listingId } });
  if (!l || !visibleTo(l, fromUserId) || l.userId === fromUserId) {
    if (l && l.userId === fromUserId) throw new HttpError(400, "That is your own listing.", "validation");
    throw new HttpError(404, "Listing not found.", "not_found");
  }
  const to = await db.user.findUnique({ where: { id: l.userId }, select: { state: true } });
  if (!to || to.state !== "ACTIVE") throw new HttpError(404, "Listing not found.", "not_found");
  // Blocks are not disclosed: the listing simply behaves as if it does not exist.
  if (await isBlockedEitherWay(fromUserId, l.userId)) throw new HttpError(404, "Listing not found.", "not_found");

  const { text, removed } = stripLinks(cleanText(rawMessage, CONTACT_LIMITS.maxLength));
  if (text.replace(/\[link removed\]/g, "").trim().length < CONTACT_LIMITS.minLength) throw new HttpError(400, `Write at least ${CONTACT_LIMITS.minLength} characters about yourself (links are removed).`, "validation");

  const burst = await rateLimit(`tf-contact:${fromUserId}`, CONTACT_LIMITS.burstPer10Min, 600);
  if (!burst.ok) throw new HttpError(429, "You are sending requests too quickly. Wait a few minutes.", "rate_limited");
  const dayAgo = new Date(Date.now() - 86400_000);
  const today = await db.teamContactRequest.count({ where: { fromUserId, createdAt: { gte: dayAgo } } });
  if (today >= CONTACT_LIMITS.perDay) throw new HttpError(429, `You can send up to ${CONTACT_LIMITS.perDay} contact requests a day.`, "daily_cap");

  const existing = await db.teamContactRequest.findFirst({ where: { fromUserId, toUserId: l.userId, OR: [{ status: { in: ["PENDING", "ACCEPTED"] } }, { status: "DECLINED", respondedAt: { gte: new Date(Date.now() - CONTACT_LIMITS.declinedCooldownDays * 86400_000) } }] }, orderBy: { createdAt: "desc" } });
  if (existing?.status === "PENDING") throw new HttpError(409, "You already have a pending request to this player.", "duplicate");
  if (existing?.status === "ACCEPTED") throw new HttpError(409, "This player already shared their contact with you.", "duplicate");
  if (existing?.status === "DECLINED") throw new HttpError(409, "This player declined an earlier request. You can try again later.", "declined");

  const messageHash = sha256(text.toLowerCase().replace(/\s+/g, " "));
  const same = await db.teamContactRequest.count({ where: { fromUserId, messageHash, createdAt: { gte: dayAgo } } });
  if (same >= CONTACT_LIMITS.sameMessageRecipients) throw new HttpError(429, "Please write a personal message instead of sending the same text to many players.", "duplicate_message");

  const r = await db.teamContactRequest.create({ data: { fromUserId, toUserId: l.userId, message: text, messageHash } });
  return { id: r.id, linksRemoved: removed };
}

export async function listContacts(userId: string) {
  const [incoming, outgoing] = await Promise.all([
    db.teamContactRequest.findMany({ where: { toUserId: userId, status: { in: ["PENDING", "ACCEPTED"] } }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.teamContactRequest.findMany({ where: { fromUserId: userId }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const ids = [...new Set([...incoming.map((r) => r.fromUserId), ...outgoing.map((r) => r.toUserId)])];
  const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, personaName: true, avatarUrl: true, state: true } });
  const u = new Map(users.map((x) => [x.id, x]));
  const who = (id: string) => { const x = u.get(id); return x && x.state === "ACTIVE" ? { personaName: x.personaName, avatarUrl: x.avatarUrl } : { personaName: "Unavailable user", avatarUrl: null }; };
  return {
    incoming: incoming.map((r) => ({ id: r.id, from: who(r.fromUserId), message: r.message, status: r.status, createdAt: r.createdAt.toISOString(), respondedAt: r.respondedAt?.toISOString() ?? null })),
    // The sender only ever sees what the recipient chose to reveal, and only after acceptance.
    outgoing: outgoing.map((r) => ({ id: r.id, to: who(r.toUserId), message: r.message, status: r.status, createdAt: r.createdAt.toISOString(), revealed: r.status === "ACCEPTED" ? (r.revealed as { steamProfile?: string; discord?: string } | null) : null })),
  };
}

export const RESPOND_SCHEMA = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept"), shareSteam: z.boolean(), shareDiscord: z.boolean() }).strict(),
  z.object({ action: z.literal("decline") }).strict(),
  z.object({ action: z.literal("withdraw") }).strict(),
]);

export async function respondContact(userId: string, id: string, a: z.infer<typeof RESPOND_SCHEMA>) {
  if (a.action === "withdraw") {
    const r = await db.teamContactRequest.updateMany({ where: { id, fromUserId: userId, status: "PENDING" }, data: { status: "WITHDRAWN", respondedAt: new Date() } });
    if (!r.count) throw new HttpError(404, "Request not found.", "not_found");
    return { status: "WITHDRAWN" };
  }
  const r = await db.teamContactRequest.findFirst({ where: { id, toUserId: userId } });
  if (!r) throw new HttpError(404, "Request not found.", "not_found");
  if (r.status !== "PENDING") throw new HttpError(409, "This request was already answered.", "conflict");
  if (a.action === "decline") {
    await db.teamContactRequest.update({ where: { id }, data: { status: "DECLINED", respondedAt: new Date() } });
    return { status: "DECLINED" };
  }
  if (!a.shareSteam && !a.shareDiscord) throw new HttpError(400, "Choose at least one contact to share, or decline.", "validation");
  const [me, listing] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { steamId: true } }),
    db.teamFinderListing.findUnique({ where: { userId }, select: { discordHandle: true } }),
  ]);
  if (a.shareDiscord && !listing?.discordHandle) throw new HttpError(400, "Add a Discord username to your listing first, or share your Steam profile only.", "validation");
  const revealed: { steamProfile?: string; discord?: string } = {};
  if (a.shareSteam) revealed.steamProfile = `https://steamcommunity.com/profiles/${me.steamId}`;
  if (a.shareDiscord && listing?.discordHandle) revealed.discord = listing.discordHandle;
  await db.teamContactRequest.update({ where: { id }, data: { status: "ACCEPTED", revealed, respondedAt: new Date() } });
  return { status: "ACCEPTED" };
}
