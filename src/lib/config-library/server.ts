/**
 * Community config library (server side). Users publish a snapshot of a text config from their own vault; every
 * publish is validated automatically, then auto-approved when clean or queued for a moderator. Only "approved" rows
 * are ever visible to anyone but their owner and staff. All counts are counted from real rows.
 */
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import type { AuditInput } from "@/lib/audit";
import { configText, isTextConfig } from "@/lib/config-vault";
import {
  LIVE_STATUSES, REPORT_REASONS, TYPE_LABEL, cleanText, commandSetHash, isIndexable, isLibraryType, slugBase, summarizeLibraryRatings, textHash, validateSubmission,
  type Finding, type LibraryRatingSummary, type LibraryStatus, type LibraryType, type ReportReason,
} from "./shared";

export const LIMITS = {
  publishPerDay: 10,
  livePerUser: 30,
  /** After this many rejected/removed configs, every new publish goes to manual review. */
  strikesForReview: 2,
  ratingsPerHour: 60,
  favoritesPerHour: 120,
  reportsPerDay: 10,
  pageSize: 24,
} as const;

async function limit(key: string, n: number, windowSec: number, message: string) {
  const rl = await rateLimit(key, n, windowSec);
  if (!rl.ok) throw new HttpError(429, message, "rate_limited");
}

type Row = Prisma.LibraryConfigGetPayload<{ include: { user: { select: { personaName: true; state: true } } } }>;
const withUser = { user: { select: { personaName: true, state: true } } } as const;

export type PublicConfig = {
  id: string; slug: string; type: LibraryType; typeLabel: string; title: string; description: string; text: string;
  creator: string | null; anonymous: boolean; hasCrosshair: boolean; status: LibraryStatus;
  rating: LibraryRatingSummary; favoriteCount: number; copyCount: number; downloadCount: number;
  approvedAt: string | null; updatedAt: string; createdAt: string; indexable: boolean;
};

function view(r: Row, mine: number | null = null): PublicConfig {
  return {
    id: r.id, slug: r.slug, type: r.type as LibraryType, typeLabel: TYPE_LABEL[r.type as LibraryType] ?? r.type, title: r.title, description: r.description, text: r.text,
    // Attribution: the Steam persona name at the time of viewing, unless the creator chose to stay anonymous.
    creator: r.anonymous || r.user.state === "DELETED" ? null : r.user.personaName, anonymous: r.anonymous, hasCrosshair: r.hasCrosshair,
    status: r.status as LibraryStatus, rating: summarizeLibraryRatings(r.ratingCount, r.ratingSum, mine), favoriteCount: r.favoriteCount,
    copyCount: r.copyCount, downloadCount: r.downloadCount, approvedAt: r.approvedAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString(), createdAt: r.createdAt.toISOString(),
    indexable: isIndexable(r),
  };
}

/* ───────────────────────────── Publishing ───────────────────────────── */

export type PublishInput = { configId: string; title: string; description?: string; type: string; anonymous?: boolean };
export type PublishResult =
  | { ok: true; slug: string; status: "approved" | "pending"; findings: Finding[] }
  | { ok: false; reason: "blocked"; findings: Finding[] }
  | { ok: false; reason: "duplicate"; original: { slug: string | null; title: string | null; pending: boolean; yours: boolean } };

async function uniqueSlug(title: string): Promise<string> {
  const base = slugBase(title);
  for (let i = 0; i < 5; i++) {
    const slug = `${base}-${randomBytes(3).toString("hex")}`;
    if (!(await db.libraryConfig.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${randomBytes(6).toString("hex")}`;
}

/** Publishes a snapshot of one of the user's own vault configs. Never touches the vault entry. */
export async function publish(userId: string, input: PublishInput): Promise<PublishResult> {
  // Ownership: the vault entry must belong to this user (another user's id is indistinguishable from a missing one).
  const src = await db.savedConfig.findFirst({ where: { id: input.configId, userId } });
  if (!src) throw new HttpError(404, "Saved configuration not found.", "not_found");
  if (!isTextConfig(src.data)) throw new HttpError(409, "Only text configs from the vault can be published. Duplicate a tool preset into the vault as text first.", "not_text");
  const text = configText(src.data).replace(/\r\n?/g, "\n");

  const v = validateSubmission({ title: input.title, description: input.description ?? "", type: input.type, text });
  if (v.blocked) return { ok: false, reason: "blocked", findings: v.findings };

  const th = textHash(text), ch = commandSetHash(text);
  const dup = await db.libraryConfig.findFirst({
    where: { status: { in: [...LIVE_STATUSES] }, OR: [{ textHash: th }, { commandSetHash: ch }] },
    orderBy: { createdAt: "asc" }, select: { slug: true, title: true, status: true, userId: true },
  });
  if (dup) {
    const visible = dup.status === "approved" || dup.userId === userId;
    return { ok: false, reason: "duplicate", original: { slug: visible ? dup.slug : null, title: visible ? dup.title : null, pending: dup.status === "pending", yours: dup.userId === userId } };
  }

  const [live, strikes] = await Promise.all([
    db.libraryConfig.count({ where: { userId, status: { in: [...LIVE_STATUSES] } } }),
    db.libraryConfig.count({ where: { userId, status: { in: ["rejected", "removed"] } } }),
  ]);
  if (live >= LIMITS.livePerUser) throw new HttpError(409, `You can have up to ${LIMITS.livePerUser} configs in the library. Unpublish one to publish another.`, "library_limit");
  await limit(`lib:publish:${userId}`, LIMITS.publishPerDay, 86400, "You have published the maximum number of configs for today. Please try again tomorrow.");

  const findings = [...v.findings];
  if (strikes >= LIMITS.strikesForReview) findings.push({ code: "account_review", severity: "review", message: "Earlier configs from this account were rejected, so a moderator checks new ones first." });
  const status = findings.some((f) => f.severity === "review") ? "pending" : "approved";
  const now = new Date();
  const row = await db.libraryConfig.create({
    data: {
      slug: await uniqueSlug(v.title), userId, sourceConfigId: src.id, type: input.type, title: v.title, description: v.description, text,
      textHash: th, commandSetHash: ch, anonymous: !!input.anonymous, hasCrosshair: v.hasCrosshair, status, findings: findings as unknown as Prisma.InputJsonValue,
      approvedAt: status === "approved" ? now : null,
    },
  });
  return { ok: true, slug: row.slug, status, findings };
}

/** The owner's own library entries (every status), newest first. */
export async function listMine(userId: string) {
  const rows = await db.libraryConfig.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100, include: withUser });
  return rows.map((r) => ({ ...view(r), sourceConfigId: r.sourceConfigId, moderationReason: r.status === "rejected" || r.status === "removed" ? r.moderationReason : null, findings: r.findings as unknown as Finding[] }));
}

/** Owner unpublish: the library entry leaves the public library; the vault copy is untouched. */
export async function unpublish(userId: string, slug: string) {
  const r = await db.libraryConfig.findUnique({ where: { slug } });
  if (!r || r.userId !== userId) throw new HttpError(404, "Library config not found.", "not_found");
  if (r.status !== "approved" && r.status !== "pending") throw new HttpError(409, "This config is not published.", "not_published");
  await db.libraryConfig.update({ where: { id: r.id }, data: { status: "unpublished" } });
  return { ok: true as const };
}

/* ───────────────────────────── Public reads ───────────────────────────── */

export type ListQuery = { q?: string; type?: string; sort?: string; page?: number };
export const SORTS = { newest: "Newest", rated: "Top rated", copied: "Most copied", favorites: "Most favourited" } as const;

export async function listPublic(query: ListQuery) {
  const page = Math.max(1, Math.min(200, Math.floor(query.page ?? 1)));
  const q = cleanText(query.q ?? "", false).slice(0, 80);
  const where: Prisma.LibraryConfigWhereInput = { status: "approved" };
  if (isLibraryType(query.type)) where.type = query.type;
  if (q) where.OR = [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }];
  const orderBy: Prisma.LibraryConfigOrderByWithRelationInput[] =
    query.sort === "rated" ? [{ ratingCount: "desc" }, { ratingSum: "desc" }] :
    query.sort === "copied" ? [{ copyCount: "desc" }, { downloadCount: "desc" }] :
    query.sort === "favorites" ? [{ favoriteCount: "desc" }] : [];
  orderBy.push({ approvedAt: "desc" }, { id: "asc" });
  const [rows, total] = await Promise.all([
    db.libraryConfig.findMany({ where, orderBy, skip: (page - 1) * LIMITS.pageSize, take: LIMITS.pageSize, include: withUser }),
    db.libraryConfig.count({ where }),
  ]);
  let items = rows.map((r) => view(r));
  // "Top rated" ranks by the public average only where enough ratings exist; others follow by count.
  if (query.sort === "rated") items = items.sort((a, b) => (b.rating.average ?? 0) - (a.rating.average ?? 0) || b.rating.count - a.rating.count);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / LIMITS.pageSize)), q };
}

export async function countByType(): Promise<Record<string, number>> {
  const g = await db.libraryConfig.groupBy({ by: ["type"], where: { status: "approved" }, _count: { _all: true } });
  return Object.fromEntries(g.map((x) => [x.type, x._count._all]));
}

/**
 * One config for a viewer. Approved configs are public; any other status is visible only to its owner and to staff
 * (anyone else gets null, exactly like a missing slug).
 */
export async function getForViewer(slug: string, viewer?: { id: string; staff?: boolean } | null) {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const r = await db.libraryConfig.findUnique({ where: { slug }, include: withUser });
  if (!r) return null;
  const owner = !!viewer && viewer.id === r.userId;
  if (r.status !== "approved" && !owner && !viewer?.staff) return null;
  const [mine, fav] = viewer ? await Promise.all([
    db.libraryRating.findUnique({ where: { configId_userId: { configId: r.id, userId: viewer.id } }, select: { stars: true } }),
    db.libraryFavorite.findUnique({ where: { configId_userId: { configId: r.id, userId: viewer.id } }, select: { id: true } }),
  ]) : [null, null];
  return { ...view(r, mine?.stars ?? null), owner, favorited: !!fav, findings: owner || viewer?.staff ? (r.findings as unknown as Finding[]) : [], moderationReason: owner ? r.moderationReason : null };
}

async function approvedOr404(slug: string) {
  const r = await db.libraryConfig.findUnique({ where: { slug }, select: { id: true, userId: true, status: true } });
  if (!r || r.status !== "approved") throw new HttpError(404, "Library config not found.", "not_found");
  return r;
}

/* ───────────────────────────── Ratings & favourites ───────────────────────────── */

async function recount(tx: Prisma.TransactionClient, configId: string) {
  const [agg, favs] = await Promise.all([
    tx.libraryRating.aggregate({ where: { configId }, _count: { _all: true }, _sum: { stars: true } }),
    tx.libraryFavorite.count({ where: { configId } }),
  ]);
  return tx.libraryConfig.update({ where: { id: configId }, data: { ratingCount: agg._count._all, ratingSum: agg._sum.stars ?? 0, favoriteCount: favs } });
}

/** One rating per user per config, changeable. Creators cannot rate their own configs. */
export async function rate(userId: string, slug: string, stars: number | null): Promise<LibraryRatingSummary> {
  const c = await approvedOr404(slug);
  if (c.userId === userId) throw new HttpError(403, "You cannot rate your own config.", "own_config");
  if (stars !== null && (!Number.isInteger(stars) || stars < 1 || stars > 5)) throw new HttpError(400, "Choose 1 to 5 stars.", "validation");
  await limit(`lib:rate:${userId}`, LIMITS.ratingsPerHour, 3600, "Too many rating changes. Please try again later.");
  const u = await db.$transaction(async (tx) => {
    if (stars === null) await tx.libraryRating.deleteMany({ where: { configId: c.id, userId } });
    else await tx.libraryRating.upsert({ where: { configId_userId: { configId: c.id, userId } }, create: { configId: c.id, userId, stars }, update: { stars } });
    return recount(tx, c.id);
  });
  return summarizeLibraryRatings(u.ratingCount, u.ratingSum, stars);
}

export async function setFavorite(userId: string, slug: string, on: boolean) {
  const c = await approvedOr404(slug);
  await limit(`lib:fav:${userId}`, LIMITS.favoritesPerHour, 3600, "Too many changes. Please try again later.");
  const u = await db.$transaction(async (tx) => {
    if (on) await tx.libraryFavorite.createMany({ data: [{ configId: c.id, userId }], skipDuplicates: true });
    else await tx.libraryFavorite.deleteMany({ where: { configId: c.id, userId } });
    return recount(tx, c.id);
  });
  return { favorited: on, favoriteCount: u.favoriteCount };
}

export async function myFavorites(userId: string) {
  const rows = await db.libraryFavorite.findMany({ where: { userId, config: { status: "approved" } }, orderBy: { createdAt: "desc" }, take: 100, include: { config: { include: withUser } } });
  return rows.map((f) => view(f.config));
}

/**
 * Copy / download counters. Counted at most once per visitor (user id or IP hash) per config per day, so reloading or
 * scripted clicks cannot inflate them. Returns whether this event was counted.
 */
export async function countUse(slug: string, kind: "copy" | "download", visitorKey: string): Promise<boolean> {
  const c = await approvedOr404(slug);
  const rl = await rateLimit(`lib:${kind}:${c.id}:${visitorKey}`, 1, 86400);
  if (!rl.ok) return false;
  await db.libraryConfig.update({ where: { id: c.id }, data: kind === "copy" ? { copyCount: { increment: 1 } } : { downloadCount: { increment: 1 } } });
  return true;
}

/** Plain-text download of an approved config (never executed; served as an attachment). */
export async function downloadText(slug: string) {
  const r = await db.libraryConfig.findUnique({ where: { slug }, select: { status: true, text: true, slug: true } });
  if (!r || r.status !== "approved") return null;
  return { filename: `${r.slug.replace(/-[0-9a-f]{6}$/, "")}.cfg`, text: r.text };
}

/* ───────────────────────────── Abuse reports ───────────────────────────── */

export async function report(userId: string, slug: string, reason: string, message: string) {
  const c = await approvedOr404(slug);
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new HttpError(400, "Choose a reason.", "validation");
  const msg = cleanText(message ?? "").slice(0, 1000);
  if (c.userId === userId) throw new HttpError(409, "Unpublish your own config instead of reporting it.", "own_config");
  const open = await db.libraryReport.findFirst({ where: { configId: c.id, userId, status: "open" }, select: { id: true } });
  if (open) return { ok: true as const, duplicate: true };
  await limit(`lib:report:${userId}`, LIMITS.reportsPerDay, 86400, "You have sent the maximum number of reports for today.");
  await db.libraryReport.create({ data: { configId: c.id, userId, reason: reason as ReportReason, message: msg } });
  return { ok: true as const, duplicate: false };
}

/* ───────────────────────────── Moderation (staff) ───────────────────────────── */

type ModActor = { id: string; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<unknown> };

export async function listQueue(p: { status?: string; page: number; size: number }) {
  const where: Prisma.LibraryConfigWhereInput = p.status ? { status: p.status } : {};
  const [rows, total, groups, openReports] = await Promise.all([
    db.libraryConfig.findMany({ where, orderBy: { createdAt: p.status === "pending" ? "asc" : "desc" }, skip: (p.page - 1) * p.size, take: p.size, include: { user: { select: { id: true, personaName: true, state: true } }, _count: { select: { reports: { where: { status: "open" } } } } } }),
    db.libraryConfig.count({ where }),
    db.libraryConfig.groupBy({ by: ["status"], _count: { _all: true } }),
    db.libraryReport.count({ where: { status: "open" } }),
  ]);
  const byStatus = Object.fromEntries(groups.map((g) => [g.status, g._count._all])) as Record<string, number>;
  return { rows, total, byStatus, openReports };
}

export async function listReports(status = "open") {
  return db.libraryReport.findMany({ where: { status }, orderBy: { createdAt: "asc" }, take: 100, include: { config: { select: { id: true, slug: true, title: true, status: true } } } });
}

const MOVES: Record<"approve" | "reject" | "remove", { from: string[]; to: LibraryStatus }> = {
  approve: { from: ["pending", "rejected", "removed"], to: "approved" },
  reject: { from: ["pending"], to: "rejected" },
  remove: { from: ["approved", "pending"], to: "removed" },
};

/** Approve, reject or unpublish (remove) a config. Reject and remove need a reason, which the owner sees. Audited. */
export async function moderate(actor: ModActor, id: string, action: keyof typeof MOVES, reason?: string) {
  const m = MOVES[action];
  if (!m) throw new HttpError(400, "Unknown action.", "validation");
  const r = await db.libraryConfig.findUnique({ where: { id } });
  if (!r) throw new HttpError(404, "Library config not found.", "not_found");
  if (!m.from.includes(r.status)) throw new HttpError(409, `A ${r.status} config cannot be moved to ${m.to}.`, "bad_state");
  const why = cleanText(reason ?? "", false).slice(0, 500);
  if (action !== "approve" && why.length < 5) throw new HttpError(400, "A reason of at least 5 characters is required; the creator sees it.", "reason_required");
  if (action === "approve") {
    // Approving must not create a public duplicate of a config that is already live.
    const dup = await db.libraryConfig.findFirst({ where: { id: { not: r.id }, status: "approved", OR: [{ textHash: r.textHash }, { commandSetHash: r.commandSetHash }] }, select: { slug: true } });
    if (dup) throw new HttpError(409, `An identical config is already published (/configs/${dup.slug}).`, "duplicate");
  }
  const now = new Date();
  const u = await db.libraryConfig.update({
    where: { id },
    data: { status: m.to, moderatedById: actor.id, moderatedAt: now, moderationReason: action === "approve" ? null : why, ...(action === "approve" && !r.approvedAt ? { approvedAt: now } : {}) },
  });
  if (action !== "approve") await db.libraryReport.updateMany({ where: { configId: id, status: "open" }, data: { status: "resolved", resolution: `config ${m.to}: ${why}`, resolvedById: actor.id, resolvedAt: now } });
  await actor.log({ action: `library.${action}`, subjectType: "LibraryConfig", subjectId: id, before: { status: r.status }, after: { status: u.status, slug: u.slug }, reason: why || undefined });
  return u;
}

export async function resolveReport(actor: ModActor, id: string, action: "resolve" | "dismiss", note?: string) {
  const r = await db.libraryReport.findUnique({ where: { id } });
  if (!r) throw new HttpError(404, "Report not found.", "not_found");
  if (r.status !== "open") throw new HttpError(409, "This report is already closed.", "closed");
  const why = cleanText(note ?? "", false).slice(0, 500);
  const u = await db.libraryReport.update({ where: { id }, data: { status: action === "resolve" ? "resolved" : "dismissed", resolution: why || null, resolvedById: actor.id, resolvedAt: new Date() } });
  await actor.log({ action: `library.report_${action}`, subjectType: "LibraryReport", subjectId: id, before: { status: r.status }, after: { status: u.status, configId: r.configId }, reason: why || undefined });
  return u;
}

/* ───────────────────────────── Sitemap, export, deletion ───────────────────────────── */

export async function indexableConfigs(): Promise<{ slug: string; lastmod: string; revision: string }[]> {
  const rows = await db.libraryConfig.findMany({ where: { status: "approved" }, select: { slug: true, status: true, description: true, hasCrosshair: true, updatedAt: true }, orderBy: { approvedAt: "desc" }, take: 45000 });
  return rows.filter(isIndexable).map((r) => ({ slug: r.slug, lastmod: r.updatedAt.toISOString().slice(0, 10), revision: r.updatedAt.toISOString() }));
}

/** The library index is indexable only once it lists enough real, indexable configs. */
export const LIBRARY_INDEX_MIN = 3;

export async function exportLibrary(userId: string) {
  const [configs, ratings, favorites, reports] = await Promise.all([
    db.libraryConfig.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.libraryRating.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { config: { select: { slug: true } } } }),
    db.libraryFavorite.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { config: { select: { slug: true } } } }),
    db.libraryReport.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { config: { select: { slug: true } } } }),
  ]);
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    published: configs.map((c) => ({ slug: c.slug, type: c.type, title: c.title, description: c.description, text: c.text, anonymous: c.anonymous, status: c.status, moderationReason: c.moderationReason, ratingCount: c.ratingCount, favoriteCount: c.favoriteCount, copyCount: c.copyCount, downloadCount: c.downloadCount, createdAt: iso(c.createdAt), approvedAt: iso(c.approvedAt) })),
    ratings: ratings.map((r) => ({ config: r.config.slug, stars: r.stars, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) })),
    favorites: favorites.map((f) => ({ config: f.config.slug, createdAt: iso(f.createdAt) })),
    reports: reports.map((r) => ({ config: r.config.slug, reason: r.reason, message: r.message, status: r.status, createdAt: iso(r.createdAt) })),
  };
}

/**
 * On account deletion: the user's published configs go (with their ratings, favourites and reports); the user's
 * ratings and favourites on other configs go and those counts are recounted; reports they filed lose the link.
 */
export async function eraseLibrary(tx: Prisma.TransactionClient, userId: string) {
  const touched = new Set([
    ...(await tx.libraryRating.findMany({ where: { userId }, select: { configId: true } })).map((r) => r.configId),
    ...(await tx.libraryFavorite.findMany({ where: { userId }, select: { configId: true } })).map((r) => r.configId),
  ]);
  const configs = await tx.libraryConfig.deleteMany({ where: { userId } });
  await tx.libraryRating.deleteMany({ where: { userId } });
  await tx.libraryFavorite.deleteMany({ where: { userId } });
  for (const id of touched) if (await tx.libraryConfig.findUnique({ where: { id }, select: { id: true } })) await recount(tx, id);
  await tx.libraryReport.updateMany({ where: { userId }, data: { userId: null } });
  return { configs: configs.count };
}
