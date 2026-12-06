import type { Case, User } from "@prisma/client";
import { db } from "./db";
import { decrypt, encrypt, publicId } from "./crypto";
import { getSetting, flag } from "./settings";
import { rateLimit } from "./ratelimit";
import { HttpError } from "./session";
import { audit } from "./audit";
import { getProfile } from "./steam/api";
import { isSteamId64 } from "./steam/ids";

/** Mirrors CS2's own in-game report categories. */
export const REPORT_REASONS = {
  aim_hacking: "Aim hacking",
  wall_hacking: "Wall hacking",
  other_hacking: "Other hacking",
  griefing: "Griefing",
  abusive_comms: "Abusive communications or profile",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const STATUS_LABEL = {
  PREPARED: "Prepared",
  USER_MARKED_SUBMITTED: "Marked as submitted by you (not independently verified)",
  ARCHIVED: "Archived",
} as const;

export type CaseInput = { targetSteamId: string; reason: ReportReason; matchContext?: string; evidence?: string };

export type CaseView = {
  publicId: string;
  targetSteamId: string;
  targetName: string | null;
  reason: string;
  reasonLabel: string;
  matchContext: string | null;
  evidence: string | null;
  evidenceExpiresAt: string | null;
  status: keyof typeof STATUS_LABEL;
  statusLabel: string;
  enhanced: boolean;
  createdAt: string;
  submittedMarkedAt: string | null;
  archivedAt: string | null;
};

export function viewCase(c: Case): CaseView {
  let evidence: string | null = null;
  if (c.evidenceEnc && (!c.evidenceExpiresAt || c.evidenceExpiresAt > new Date())) {
    try { evidence = decrypt(c.evidenceEnc); } catch { evidence = null; }
  }
  return {
    publicId: c.publicId,
    targetSteamId: c.targetSteamId,
    targetName: c.targetName,
    reason: c.reason,
    reasonLabel: REPORT_REASONS[c.reason as ReportReason] ?? c.reason,
    matchContext: c.matchContext,
    evidence,
    evidenceExpiresAt: c.evidenceExpiresAt?.toISOString() ?? null,
    status: c.status,
    statusLabel: STATUS_LABEL[c.status],
    enhanced: c.enhanced,
    createdAt: c.createdAt.toISOString(),
    submittedMarkedAt: c.submittedMarkedAt?.toISOString() ?? null,
    archivedAt: c.archivedAt?.toISOString() ?? null,
  };
}

/**
 * Creates a private case with the anti-abuse rules:
 * feature flag + per-user restriction, daily cap, self-report block,
 * de-duplication per reporter/target/time window, and a targeting-campaign signal for staff.
 */
export async function createCase(user: User, input: CaseInput): Promise<{ case: Case; deduplicated: boolean }> {
  if (!(await flag("flag.reporting"))) throw new HttpError(503, "Report preparation is temporarily disabled.", "reporting_disabled");
  if (user.restrictReporting) throw new HttpError(403, "Report preparation is restricted on your account. Contact support to appeal.", "restricted");
  if (!isSteamId64(input.targetSteamId)) throw new HttpError(400, "Invalid SteamID.", "validation");
  if (input.targetSteamId === user.steamId) throw new HttpError(400, "You cannot prepare a report against your own account.", "self_report");

  // De-duplicate first so repeat clicks never consume the daily allowance.
  const windowDays = await getSetting("limit.cases_per_target_days");
  const since = new Date(Date.now() - windowDays * 86400_000);
  const existing = await db.case.findFirst({ where: { reporterId: user.id, targetSteamId: input.targetSteamId, createdAt: { gte: since }, removedAt: null }, orderBy: { createdAt: "desc" } });
  if (existing) return { case: existing, deduplicated: true };

  const perDay = await getSetting("limit.cases_per_day");
  const rl = await rateLimit(`cases:${user.id}`, perDay, 86400);
  if (!rl.ok) throw new HttpError(429, `You have reached the limit of ${perDay} new cases per day. This limit exists to prevent misuse.`, "rate_limited");

  const profile = await getProfile(input.targetSteamId).catch(() => null);
  const evidenceDays = await getSetting("retention.evidence_days");
  const c = await db.case.create({
    data: {
      publicId: publicId("CSP"),
      reporterId: user.id,
      targetSteamId: input.targetSteamId,
      targetName: profile?.summary?.personaName ?? null,
      reason: input.reason,
      matchContext: input.matchContext?.trim() || null,
      evidenceEnc: input.evidence?.trim() ? encrypt(input.evidence.trim()) : null,
      evidenceExpiresAt: input.evidence?.trim() ? new Date(Date.now() + evidenceDays * 86400_000) : null,
    },
  });

  // Targeting-campaign signal: many distinct reporters preparing cases for one account in 24h.
  const distinct = await db.case.findMany({ where: { targetSteamId: input.targetSteamId, createdAt: { gte: new Date(Date.now() - 86400_000) } }, select: { reporterId: true }, distinct: ["reporterId"] });
  if (distinct.length >= 5) {
    await db.user.updateMany({ where: { id: user.id, NOT: { riskFlags: { has: "possible_campaign" } } }, data: { riskFlags: { push: "possible_campaign" } } });
    await audit({ action: "safety.campaign_signal", subjectType: "Case", subjectId: c.id, after: { distinctReporters24h: distinct.length }, reason: "automatic" });
  }
  return { case: c, deduplicated: false };
}

/** Object-level authorization: a case is only ever loaded together with its owner id. */
export async function getOwnCase(user: User, pid: string): Promise<Case> {
  const c = await db.case.findFirst({ where: { publicId: pid, reporterId: user.id, removedAt: null } });
  if (!c) throw new HttpError(404, "Case not found.", "not_found");
  return c;
}
