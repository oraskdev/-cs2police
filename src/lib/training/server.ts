import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { HttpError } from "@/lib/session";
import { ACHIEVEMENT_KEYS, earnedAchievements, type AchievementKey } from "./achievements";
import { validateResult, type TrainingKind, type TrainingRecord } from "./kinds";
import { BOARDS, BOARD_SIZE, rankBoard, type BoardEntry, type BoardId } from "./leaderboard";
import { WEEKLY_GOAL_DEFAULT, WEEKLY_GOAL_MAX, WEEKLY_GOAL_MIN, utcDay, weekStart } from "./stats";

export const RESULTS_PER_HOUR = 120;
/** History loaded for statistics and achievements. */
export const HISTORY_LIMIT = 2000;

export type TrainingProfileView = { leaderboardOptIn: boolean; weeklyGoal: number };
export type TrainingSummary = { records: TrainingRecord[]; achievements: { key: AchievementKey; unlockedAt: string }[]; profile: TrainingProfileView };

function toRecord(r: { id: string; kind: string; score: number; durationMs: number; detail: Prisma.JsonValue; createdAt: Date }): TrainingRecord {
  return { id: r.id, kind: r.kind as TrainingKind, score: r.score, durationMs: r.durationMs, detail: (r.detail ?? {}) as Record<string, unknown>, at: r.createdAt.toISOString() };
}

export async function loadRecords(userId: string): Promise<TrainingRecord[]> {
  const rows = await db.trainingResult.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT, select: { id: true, kind: true, score: true, durationMs: true, detail: true, createdAt: true } });
  return rows.reverse().map(toRecord);
}

export async function getProfile(userId: string): Promise<TrainingProfileView> {
  const p = await db.trainingProfile.findUnique({ where: { userId } });
  return { leaderboardOptIn: p?.leaderboardOptIn ?? false, weeklyGoal: p?.weeklyGoal ?? WEEKLY_GOAL_DEFAULT };
}

/** Recomputes achievements from the stored history and records any new ones. Returns the newly unlocked keys. */
export async function syncAchievements(userId: string, records?: TrainingRecord[]): Promise<AchievementKey[]> {
  const recs = records ?? (await loadRecords(userId));
  const hasSavedConfig = (await db.savedConfig.count({ where: { userId } })) > 0; // read-only check
  const earned = earnedAchievements(recs, { hasSavedConfig, today: utcDay(Date.now()) });
  const have = new Set((await db.achievement.findMany({ where: { userId }, select: { key: true } })).map((a) => a.key));
  const fresh = earned.filter((k) => !have.has(k));
  if (fresh.length) await db.achievement.createMany({ data: fresh.map((key) => ({ userId, key })), skipDuplicates: true });
  return fresh;
}

export async function getSummary(userId: string): Promise<TrainingSummary> {
  const records = await loadRecords(userId);
  await syncAchievements(userId, records);
  const [rows, profile] = await Promise.all([
    db.achievement.findMany({ where: { userId }, orderBy: { unlockedAt: "asc" } }),
    getProfile(userId),
  ]);
  return {
    records,
    achievements: rows.filter((a) => (ACHIEVEMENT_KEYS as string[]).includes(a.key)).map((a) => ({ key: a.key as AchievementKey, unlockedAt: a.unlockedAt.toISOString() })),
    profile,
  };
}

/** Saves one result after rate limiting and plausibility validation. Implausible results are refused, not stored. */
export async function saveResult(user: User, raw: unknown): Promise<{ record: TrainingRecord; newAchievements: AchievementKey[] }> {
  const rl = await rateLimit(`training:${user.id}`, RESULTS_PER_HOUR, 3600);
  if (!rl.ok) throw new HttpError(429, `You can save up to ${RESULTS_PER_HOUR} training results per hour. Try again later.`, "rate_limited");
  const v = validateResult(raw);
  if (!v.ok) throw new HttpError(422, `Result not saved: ${v.reason}`, "implausible");
  const row = await db.trainingResult.create({ data: { userId: user.id, kind: v.value.kind, score: v.value.score, durationMs: v.value.durationMs, detail: v.value.detail as Prisma.InputJsonValue } });
  const newAchievements = await syncAchievements(user.id);
  return { record: toRecord(row), newAchievements };
}

export async function setProfile(userId: string, p: { leaderboardOptIn?: boolean; weeklyGoal?: number }): Promise<TrainingProfileView> {
  const data: { leaderboardOptIn?: boolean; weeklyGoal?: number } = {};
  if (typeof p.leaderboardOptIn === "boolean") data.leaderboardOptIn = p.leaderboardOptIn;
  if (typeof p.weeklyGoal === "number") data.weeklyGoal = Math.min(WEEKLY_GOAL_MAX, Math.max(WEEKLY_GOAL_MIN, Math.round(p.weeklyGoal)));
  const r = await db.trainingProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return { leaderboardOptIn: r.leaderboardOptIn, weeklyGoal: r.weeklyGoal };
}

/** This week's (Monday 00:00 UTC onward) board. Only opted-in, active, non-deleted users; staff-hidden rows excluded. */
export async function leaderboard(board: BoardId, now = new Date()): Promise<{ week: string; entries: BoardEntry[] }> {
  const week = weekStart(now);
  const rows = await db.trainingResult.findMany({
    where: {
      kind: BOARDS[board].kind, hiddenAt: null, createdAt: { gte: new Date(`${week}T00:00:00Z`) },
      user: { state: "ACTIVE", deletedAt: null, trainingProfile: { leaderboardOptIn: true } },
    },
    select: { id: true, userId: true, score: true, detail: true, createdAt: true, hiddenAt: true, user: { select: { personaName: true } } },
    orderBy: { createdAt: "asc" },
    take: 20000,
  });
  const entries = rankBoard(board, rows.map((r) => ({ id: r.id, userId: r.userId, score: r.score, detail: r.detail, createdAt: r.createdAt, hiddenAt: r.hiddenAt, optedIn: true, name: r.user.personaName })), BOARD_SIZE);
  return { week, entries };
}

/** Staff action: hide one result from the public leaderboards. Always audited. */
export async function hideResult(actor: User, resultId: string, reason: string, ipHash?: string | null): Promise<void> {
  const r = await db.trainingResult.findUnique({ where: { id: resultId } });
  if (!r) throw new HttpError(404, "Result not found.", "not_found");
  if (r.hiddenAt) return;
  await db.$transaction(async (tx) => {
    await tx.trainingResult.update({ where: { id: resultId }, data: { hiddenAt: new Date(), hiddenReason: reason } });
    await audit({ actorId: actor.id, actorRole: actor.role, action: "training.result.hide", subjectType: "TrainingResult", subjectId: resultId, before: { hiddenAt: null }, after: { hidden: true, kind: r.kind, score: r.score, userId: r.userId }, reason, ipHash: ipHash ?? null }, tx);
  });
}
