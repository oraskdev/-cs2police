import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./session";
import { rateLimit } from "./ratelimit";
import { getTool } from "@/tools/registry";
import type { AuditInput } from "./audit";
import {
  BODY_MAX, BODY_MIN, FEEDBACK_STATUSES, PUBLIC_STATUSES, STAFF_NOTE_MAX, SURVEY_CONTEXTS, TITLE_MAX, TITLE_MIN,
  cleanText, isVotableStatus, summarizeRatings, type FeedbackStatus, type RatingSummary, type SurveyContext,
} from "./feedback-shared";

/**
 * Community feedback: moderated feature suggestions, votes, tool ratings and the optional usefulness survey.
 * Every figure shown publicly is counted from real rows; nothing is seeded, estimated or padded.
 * Bug reports and general feedback go through the support ticket system (/api/support).
 */

/** Per-user abuse limits. */
export const LIMITS = {
  suggestPerDay: 5,
  pendingPerUser: 10,
  spamStrikes: 3,
  votesPerHour: 60,
  ratingsPerHour: 30,
  surveysPerDay: 10,
} as const;

async function limit(key: string, n: number, windowSec: number, message: string) {
  const rl = await rateLimit(key, n, windowSec);
  if (!rl.ok) throw new HttpError(429, message, "rate_limited");
}

function validTool(slug: string | null | undefined): string | null {
  if (!slug) return null;
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !getTool(slug)) throw new HttpError(400, "Unknown tool.", "validation");
  return slug;
}

/* ───────────────────────────── Suggestions ───────────────────────────── */

export async function createSuggestion(userId: string, input: { title: string; body: string; toolSlug?: string | null }) {
  const title = cleanText(input.title, false);
  const body = cleanText(input.body);
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) throw new HttpError(400, `The title must be ${TITLE_MIN}–${TITLE_MAX} characters.`, "validation");
  if (body.length < BODY_MIN || body.length > BODY_MAX) throw new HttpError(400, `The description must be ${BODY_MIN}–${BODY_MAX} characters.`, "validation");
  const toolSlug = validTool(input.toolSlug);

  const [spam, pending, dup] = await Promise.all([
    db.feedbackItem.count({ where: { userId, status: "spam" } }),
    db.feedbackItem.count({ where: { userId, status: "pending" } }),
    db.feedbackItem.findFirst({ where: { userId, title: { equals: title, mode: "insensitive" }, status: { in: ["pending", ...PUBLIC_STATUSES] } }, select: { id: true } }),
  ]);
  if (spam >= LIMITS.spamStrikes) throw new HttpError(403, "Suggestions from this account are paused after earlier submissions were removed as spam. Contact support if you think this is a mistake.", "feedback_blocked");
  if (pending >= LIMITS.pendingPerUser) throw new HttpError(429, "You already have several suggestions waiting for review. Please wait until they have been reviewed.", "too_many_pending");
  if (dup) throw new HttpError(409, "You have already sent a suggestion with this title.", "duplicate");
  await limit(`fb:suggest:${userId}`, LIMITS.suggestPerDay, 86400, "You have sent the maximum number of suggestions for today. Please try again tomorrow.");

  return db.feedbackItem.create({ data: { userId, title, body, toolSlug }, select: { id: true, status: true, createdAt: true } });
}

/** The signed-in user's own suggestions. `spam` is shown to its author as "not planned", like `declined`. */
export async function listMine(userId: string) {
  const rows = await db.feedbackItem.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, title: true, body: true, status: true, toolSlug: true, voteCount: true, createdAt: true } });
  return rows.map((r) => ({ ...r, status: (r.status === "spam" ? "declined" : r.status) as FeedbackStatus, createdAt: r.createdAt.toISOString() }));
}

export type RoadmapItem = { id: string; title: string; body: string; status: FeedbackStatus; toolSlug: string | null; voteCount: number; createdAt: string; updatedAt: string };

/** Public roadmap: approved items only. Submitter identity is never selected. */
export async function listRoadmap(): Promise<RoadmapItem[]> {
  const rows = await db.feedbackItem.findMany({
    where: { status: { in: [...PUBLIC_STATUSES] } },
    orderBy: [{ voteCount: "desc" }, { createdAt: "asc" }],
    take: 500,
    select: { id: true, title: true, body: true, status: true, toolSlug: true, voteCount: true, createdAt: true, updatedAt: true },
  });
  return rows.map((r) => ({ ...r, status: r.status as FeedbackStatus, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() }));
}

export async function roadmapCount(): Promise<number> {
  return db.feedbackItem.count({ where: { status: { in: [...PUBLIC_STATUSES] } } });
}

export async function lastRoadmapUpdate(): Promise<Date | null> {
  const r = await db.feedbackItem.findFirst({ where: { status: { in: [...PUBLIC_STATUSES] } }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } });
  return r?.updatedAt ?? null;
}

/* ───────────────────────────────── Votes ───────────────────────────────── */

async function recount(tx: Prisma.TransactionClient, itemId: string): Promise<number> {
  const n = await tx.feedbackVote.count({ where: { itemId } });
  await tx.feedbackItem.update({ where: { id: itemId }, data: { voteCount: n } });
  return n;
}

/** Item ids (from the given list) the user has voted for. */
export async function myVotes(userId: string, itemIds?: string[]): Promise<string[]> {
  const rows = await db.feedbackVote.findMany({ where: { userId, ...(itemIds ? { itemId: { in: itemIds } } : {}) }, select: { itemId: true } });
  return rows.map((r) => r.itemId);
}

/** Idempotent: voting twice leaves one vote. Only approved/planned items accept votes. */
export async function setVote(userId: string, itemId: string, on: boolean): Promise<{ voted: boolean; voteCount: number }> {
  const item = await db.feedbackItem.findUnique({ where: { id: itemId }, select: { status: true } });
  // Not-yet-public items are indistinguishable from missing ones.
  if (!item || !(PUBLIC_STATUSES as readonly string[]).includes(item.status)) throw new HttpError(404, "Suggestion not found.", "not_found");
  if (on && !isVotableStatus(item.status)) throw new HttpError(409, "Voting is closed for this item.", "voting_closed");
  await limit(`fb:vote:${userId}`, LIMITS.votesPerHour, 3600, "Too many vote changes. Please try again later.");
  return db.$transaction(async (tx) => {
    if (on) await tx.feedbackVote.createMany({ data: [{ itemId, userId }], skipDuplicates: true });
    else await tx.feedbackVote.deleteMany({ where: { itemId, userId } });
    return { voted: on, voteCount: await recount(tx, itemId) };
  });
}

/* ──────────────────────────────── Ratings ──────────────────────────────── */

export async function ratingSummary(toolSlug: string, userId?: string | null): Promise<RatingSummary> {
  validTool(toolSlug);
  const [agg, mine] = await Promise.all([
    db.toolRating.aggregate({ where: { toolSlug }, _count: { _all: true }, _sum: { stars: true } }),
    userId ? db.toolRating.findUnique({ where: { toolSlug_userId: { toolSlug, userId } }, select: { stars: true } }) : null,
  ]);
  return summarizeRatings({ count: agg._count._all, sum: agg._sum.stars ?? 0 }, mine?.stars ?? null);
}

/** One rating per user per tool; rating again changes it. */
export async function rateTool(userId: string, toolSlug: string, stars: number): Promise<RatingSummary> {
  validTool(toolSlug);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new HttpError(400, "Choose 1 to 5 stars.", "validation");
  await limit(`fb:rate:${userId}`, LIMITS.ratingsPerHour, 3600, "Too many rating changes. Please try again later.");
  await db.toolRating.upsert({ where: { toolSlug_userId: { toolSlug, userId } }, create: { toolSlug, userId, stars }, update: { stars } });
  return ratingSummary(toolSlug, userId);
}

export async function removeRating(userId: string, toolSlug: string): Promise<RatingSummary> {
  validTool(toolSlug);
  await limit(`fb:rate:${userId}`, LIMITS.ratingsPerHour, 3600, "Too many rating changes. Please try again later.");
  await db.toolRating.deleteMany({ where: { toolSlug, userId } });
  return ratingSummary(toolSlug, userId);
}

/* ───────────────────────────────── Survey ───────────────────────────────── */

/** Optional "how useful was this?" answer. `limitKey` is the user id or an IP hash for signed-out visitors. */
export async function submitSurvey(p: { userId: string | null; limitKey: string; context: SurveyContext; score: number }) {
  if (!(SURVEY_CONTEXTS as readonly string[]).includes(p.context)) throw new HttpError(400, "Unknown survey.", "validation");
  if (!Number.isInteger(p.score) || p.score < 1 || p.score > 5) throw new HttpError(400, "Choose a score from 1 to 5.", "validation");
  await limit(`fb:survey:${p.limitKey}`, LIMITS.surveysPerDay, 86400, "Thanks, we already have your answer for today.");
  await db.surveyResponse.create({ data: { userId: p.userId, context: p.context, score: p.score } });
}

/* ─────────────────────────────── Moderation ─────────────────────────────── */

export type ModActor = { id: string; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void> };

export async function listQueue(f: { status?: string }, page: { skip: number; take: number }) {
  const where: Prisma.FeedbackItemWhereInput = f.status ? { status: f.status } : {};
  const [rows, total, counts] = await Promise.all([
    db.feedbackItem.findMany({ where, orderBy: f.status === "pending" || !f.status ? [{ createdAt: "asc" }] : [{ voteCount: "desc" }, { createdAt: "asc" }], skip: page.skip, take: page.take, include: { user: { select: { id: true, personaName: true, state: true } } } }),
    db.feedbackItem.count({ where }),
    db.feedbackItem.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const byStatus = Object.fromEntries(FEEDBACK_STATUSES.map((s) => [s, counts.find((c) => c.status === s)?._count._all ?? 0])) as Record<FeedbackStatus, number>;
  return { rows, total, byStatus };
}

/** Change status (and optionally fix the title/description or set an internal note). Every change is audited. */
export async function moderate(actor: ModActor, id: string, p: { status: FeedbackStatus; title?: string; body?: string; staffNote?: string | null; reason?: string }) {
  if (!(FEEDBACK_STATUSES as readonly string[]).includes(p.status)) throw new HttpError(400, "Unknown status.", "validation");
  const item = await db.feedbackItem.findUnique({ where: { id } });
  if (!item) throw new HttpError(404, "Suggestion not found.", "not_found");
  const data: Prisma.FeedbackItemUpdateInput = { status: p.status, moderatedById: actor.id, moderatedAt: new Date() };
  if (p.title !== undefined) {
    const t = cleanText(p.title, false);
    if (t.length < TITLE_MIN || t.length > TITLE_MAX) throw new HttpError(400, `The title must be ${TITLE_MIN}–${TITLE_MAX} characters.`, "validation");
    data.title = t;
  }
  if (p.body !== undefined) {
    const b = cleanText(p.body);
    if (b.length < BODY_MIN || b.length > BODY_MAX) throw new HttpError(400, `The description must be ${BODY_MIN}–${BODY_MAX} characters.`, "validation");
    data.body = b;
  }
  if (p.staffNote !== undefined) data.staffNote = p.staffNote ? cleanText(p.staffNote).slice(0, STAFF_NOTE_MAX) : null;
  const u = await db.feedbackItem.update({ where: { id }, data });
  await actor.log({
    action: "feedback.moderate", subjectType: "FeedbackItem", subjectId: id,
    before: { status: item.status, title: item.title },
    after: { status: u.status, title: u.title, edited: u.title !== item.title || u.body !== item.body, noteChanged: p.staffNote !== undefined },
    reason: p.reason?.trim().slice(0, 500) || undefined,
  });
  return u;
}

/** Per-tool rating figures for staff (all tools that have at least one rating, including those below the public threshold). */
export async function ratingStats() {
  const g = await db.toolRating.groupBy({ by: ["toolSlug"], _count: { _all: true }, _avg: { stars: true }, orderBy: { _count: { toolSlug: "desc" } }, take: 200 });
  return g.map((r) => ({ toolSlug: r.toolSlug, count: r._count._all, average: r._avg.stars === null ? null : Math.round(r._avg.stars * 100) / 100 }));
}

export async function surveyStats() {
  const g = await db.surveyResponse.groupBy({ by: ["context", "score"], _count: { _all: true } });
  return SURVEY_CONTEXTS.map((c) => {
    const dist = [1, 2, 3, 4, 5].map((s) => g.find((x) => x.context === c && x.score === s)?._count._all ?? 0);
    const n = dist.reduce((a, b) => a + b, 0);
    return { context: c, count: n, distribution: dist, average: n ? Math.round((dist.reduce((a, v, i) => a + v * (i + 1), 0) / n) * 100) / 100 : null };
  });
}

/** Removes one user's rating of a tool (abuse, e.g. a coordinated rating campaign). Audited with a reason. */
export async function removeRatingAsStaff(actor: ModActor, toolSlug: string, userId: string, reason: string) {
  const r = await db.toolRating.findUnique({ where: { toolSlug_userId: { toolSlug, userId } } });
  if (!r) throw new HttpError(404, "Rating not found.", "not_found");
  await db.toolRating.delete({ where: { id: r.id } });
  await actor.log({ action: "feedback.rating_remove", subjectType: "ToolRating", subjectId: r.id, before: { toolSlug, userId, stars: r.stars }, reason });
}

export async function recentRatings(toolSlug: string) {
  return db.toolRating.findMany({ where: { toolSlug }, orderBy: { updatedAt: "desc" }, take: 100, include: { user: { select: { id: true, personaName: true, createdAt: true } } } });
}

/* ───────────────────────────── Account lifecycle ───────────────────────────── */

/** For the account data export. */
export async function exportFeedback(userId: string) {
  const [items, votes, ratings, surveys] = await Promise.all([
    db.feedbackItem.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.feedbackVote.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { item: { select: { title: true } } } }),
    db.toolRating.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.surveyResponse.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
  ]);
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    suggestions: items.map((i) => ({ title: i.title, body: i.body, tool: i.toolSlug, status: i.status === "spam" ? "declined" : i.status, voteCount: i.voteCount, createdAt: iso(i.createdAt), updatedAt: iso(i.updatedAt) })),
    votes: votes.map((v) => ({ suggestion: v.item.title, createdAt: iso(v.createdAt) })),
    toolRatings: ratings.map((r) => ({ tool: r.toolSlug, stars: r.stars, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) })),
    surveyAnswers: surveys.map((s) => ({ context: s.context, score: s.score, createdAt: iso(s.createdAt) })),
  };
}

/**
 * On account deletion: votes and ratings are removed (and vote counts recounted); suggestions that never became
 * public are deleted; public roadmap items stay but lose every link to the account; survey answers are unlinked.
 */
export async function eraseFeedback(tx: Prisma.TransactionClient, userId: string) {
  const voted = await tx.feedbackVote.findMany({ where: { userId }, select: { itemId: true } });
  await tx.feedbackVote.deleteMany({ where: { userId } });
  for (const v of voted) await recount(tx, v.itemId);
  const ratings = await tx.toolRating.deleteMany({ where: { userId } });
  const removed = await tx.feedbackItem.deleteMany({ where: { userId, status: { notIn: [...PUBLIC_STATUSES] } } });
  const unlinked = await tx.feedbackItem.updateMany({ where: { userId }, data: { userId: null } });
  await tx.surveyResponse.updateMany({ where: { userId }, data: { userId: null } });
  return { votes: voted.length, ratings: ratings.count, suggestionsRemoved: removed.count, suggestionsUnlinked: unlinked.count };
}
