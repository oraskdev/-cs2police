import { Prisma, type Case, type CaseStatus, type Role } from "@prisma/client";
import { db } from "../db";
import { decrypt } from "../crypto";
import { HttpError } from "../session";
import { ROLE_RANK } from "../rbac";
import { requireReason } from "../admin";
import { enqueue } from "../jobs/queue";
import { getSetting } from "../settings";
import type { AuditInput } from "../audit";

/**
 * Business rules for the Reports & Safety admin module. Everything here is callable without HTTP:
 * the caller passes an `Actor` whose `log` writes the audit record (adminRoute's `log` in production).
 */
export type AuditLogger = (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void>;
export type Actor = { id: string; role: Role; log: AuditLogger };

/**
 * Thresholds at which a count is highlighted as a signal for staff review.
 * These describe the behaviour of REPORTERS (volume / possible coordinated targeting).
 * They are never evidence about the reported account.
 */
export const SIGNAL_THRESHOLDS = { reporter24h: 5, targetReporters24h: 3, targetReporters7d: 5 } as const;

export const CASE_STATUSES: CaseStatus[] = ["PREPARED", "USER_MARKED_SUBMITTED", "ARCHIVED"];
export const CASE_STATUS_LABEL: Record<CaseStatus, string> = { PREPARED: "Prepared", USER_MARKED_SUBMITTED: "User-marked submitted", ARCHIVED: "Archived" };
export const RISK_FLAGS = ["report_abuse", "possible_campaign", "harassment", "manual_review"] as const;

export type CaseSignals = { reporter24h: number; targetReporters24h: number; targetReporters7d: number; flagged: boolean };

export function isFlagged(s: { reporter24h: number; targetReporters24h: number; targetReporters7d: number }): boolean {
  return s.reporter24h >= SIGNAL_THRESHOLDS.reporter24h || s.targetReporters24h >= SIGNAL_THRESHOLDS.targetReporters24h || s.targetReporters7d >= SIGNAL_THRESHOLDS.targetReporters7d;
}

export type CaseFilters = {
  status?: CaseStatus;
  reporterId?: string;
  targetSteamId?: string;
  from?: Date;
  to?: Date;
  enhanced?: boolean;
  removed?: boolean;
  signals?: boolean;
};

/** Metadata-only list row: evidence is represented by a boolean and an expiry, never by its text. */
export type CaseRow = {
  id: string;
  publicId: string;
  status: CaseStatus;
  reporterId: string;
  reporterName: string;
  reporterRestricted: boolean;
  targetSteamId: string;
  targetName: string | null;
  reason: string;
  enhanced: boolean;
  createdAt: Date;
  updatedAt: Date;
  submittedMarkedAt: Date | null;
  archivedAt: Date | null;
  removedAt: Date | null;
  hasEvidence: boolean;
  evidenceExpiresAt: Date | null;
  signals: CaseSignals;
};

// Signals are measured over the window ending at the case's own creation time, so they are stable over time.
const SIGNAL_COLS = Prisma.sql`
  (SELECT count(*)::int FROM "Case" r WHERE r."reporterId" = c."reporterId" AND r."createdAt" <= c."createdAt" AND r."createdAt" > c."createdAt" - interval '24 hours') AS "reporter24h",
  (SELECT count(DISTINCT t."reporterId")::int FROM "Case" t WHERE t."targetSteamId" = c."targetSteamId" AND t."createdAt" <= c."createdAt" AND t."createdAt" > c."createdAt" - interval '24 hours') AS "targetReporters24h",
  (SELECT count(DISTINCT t."reporterId")::int FROM "Case" t WHERE t."targetSteamId" = c."targetSteamId" AND t."createdAt" <= c."createdAt" AND t."createdAt" > c."createdAt" - interval '7 days') AS "targetReporters7d"`;

const FLAGGED = Prisma.sql`(s."reporter24h" >= ${SIGNAL_THRESHOLDS.reporter24h} OR s."targetReporters24h" >= ${SIGNAL_THRESHOLDS.targetReporters24h} OR s."targetReporters7d" >= ${SIGNAL_THRESHOLDS.targetReporters7d})`;

function caseWhere(f: CaseFilters): Prisma.Sql {
  const parts: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (f.status) parts.push(Prisma.sql`c."status" = ${f.status}::"CaseStatus"`);
  if (f.reporterId) parts.push(Prisma.sql`c."reporterId" = ${f.reporterId}`);
  if (f.targetSteamId) parts.push(Prisma.sql`c."targetSteamId" = ${f.targetSteamId}`);
  if (f.from) parts.push(Prisma.sql`c."createdAt" >= ${f.from}`);
  if (f.to) parts.push(Prisma.sql`c."createdAt" <= ${f.to}`);
  if (f.enhanced !== undefined) parts.push(Prisma.sql`c."enhanced" = ${f.enhanced}`);
  if (f.removed === true) parts.push(Prisma.sql`c."removedAt" IS NOT NULL`);
  if (f.removed === false) parts.push(Prisma.sql`c."removedAt" IS NULL`);
  return Prisma.join(parts, " AND ");
}

type RawRow = Omit<CaseRow, "signals"> & { reporter24h: number; targetReporters24h: number; targetReporters7d: number };

export async function listCases(f: CaseFilters, page: { skip: number; take: number }): Promise<{ rows: CaseRow[]; total: number }> {
  const where = caseWhere(f);
  const sig = f.signals ? Prisma.sql`WHERE ${FLAGGED}` : Prisma.empty;
  const cte = Prisma.sql`WITH s AS (
    SELECT c."id", c."publicId", c."status", c."reporterId", u."personaName" AS "reporterName", u."restrictReporting" AS "reporterRestricted",
           c."targetSteamId", c."targetName", c."reason", c."enhanced", c."createdAt", c."updatedAt", c."submittedMarkedAt", c."archivedAt", c."removedAt",
           (c."evidenceEnc" IS NOT NULL OR c."evidenceItemsEnc" IS NOT NULL) AS "hasEvidence", c."evidenceExpiresAt",
           ${SIGNAL_COLS}
    FROM "Case" c JOIN "User" u ON u."id" = c."reporterId"
    WHERE ${where})`;
  const [rows, count] = await Promise.all([
    db.$queryRaw<RawRow[]>(Prisma.sql`${cte} SELECT * FROM s ${sig} ORDER BY s."createdAt" DESC, s."id" DESC LIMIT ${page.take} OFFSET ${page.skip}`),
    db.$queryRaw<{ n: number }[]>(Prisma.sql`${cte} SELECT count(*)::int AS n FROM s ${sig}`),
  ]);
  return {
    total: count[0]?.n ?? 0,
    rows: rows.map(({ reporter24h, targetReporters24h, targetReporters7d, ...r }) => ({ ...r, signals: { reporter24h, targetReporters24h, targetReporters7d, flagged: isFlagged({ reporter24h, targetReporters24h, targetReporters7d }) } })),
  };
}

export async function signalsForCase(id: string): Promise<CaseSignals | null> {
  const r = await db.$queryRaw<{ reporter24h: number; targetReporters24h: number; targetReporters7d: number }[]>(Prisma.sql`SELECT ${SIGNAL_COLS} FROM "Case" c WHERE c."id" = ${id}`);
  return r[0] ? { ...r[0], flagged: isFlagged(r[0]) } : null;
}

export const SIGNAL_KPI_DAYS = 30;

/** KPI counts. `flagged` is bounded to recent cases so the signal query stays cheap. */
export async function caseKpis(now = new Date()) {
  const since = new Date(now.getTime() - SIGNAL_KPI_DAYS * 86400_000);
  const [total, prepared, submitted, archived, removed, flagged] = await Promise.all([
    db.case.count(),
    db.case.count({ where: { status: "PREPARED" } }),
    db.case.count({ where: { status: "USER_MARKED_SUBMITTED" } }),
    db.case.count({ where: { status: "ARCHIVED" } }),
    db.case.count({ where: { removedAt: { not: null } } }),
    db.$queryRaw<{ n: number }[]>(Prisma.sql`WITH s AS (SELECT ${SIGNAL_COLS} FROM "Case" c WHERE c."createdAt" >= ${since}) SELECT count(*)::int AS n FROM s WHERE ${FLAGGED}`).then((r) => r[0]?.n ?? 0),
  ]);
  return { total, prepared, submitted, archived, removed, flagged, flaggedSince: since };
}

/** Case metadata for staff. The encrypted evidence columns are deliberately not returned. */
export async function getCaseMeta(id: string) {
  const c = await db.case.findUnique({
    where: { id },
    select: {
      id: true, publicId: true, status: true, reporterId: true, targetSteamId: true, targetName: true, reason: true, matchContext: true, enhanced: true,
      createdAt: true, updatedAt: true, submittedMarkedAt: true, archivedAt: true, removedAt: true, removedReason: true, evidenceExpiresAt: true,
      reporter: { select: { id: true, steamId: true, personaName: true, role: true, state: true, restrictReporting: true, riskFlags: true, createdAt: true } },
    },
  });
  if (!c) return null;
  const ev = await db.case.count({ where: { id, OR: [{ evidenceEnc: { not: null } }, { evidenceItemsEnc: { not: null } }] } });
  const expired = !!c.evidenceExpiresAt && c.evidenceExpiresAt <= new Date();
  return { ...c, hasEvidence: ev > 0, evidenceExpired: expired };
}

async function loadCase(id: string): Promise<Case> {
  const c = await db.case.findUnique({ where: { id } });
  if (!c) throw new HttpError(404, "Case not found.", "not_found");
  return c;
}

function tryDecrypt(blob: string | null): string | null {
  if (!blob) return null;
  try { return decrypt(blob); } catch { return null; }
}

export type RevealedEvidence = { evidence: string | null; items: string | null; expiresAt: string | null };

/**
 * The only path by which staff can read decrypted evidence. A reason is mandatory and the audit record
 * is written BEFORE the text is returned; if the audit write fails, nothing is revealed.
 * The audit entry never contains the evidence itself.
 */
export async function revealEvidence(caseId: string, actor: Actor, reason: string | undefined | null): Promise<RevealedEvidence> {
  const why = requireReason(reason);
  const c = await loadCase(caseId);
  if (!c.evidenceEnc && !c.evidenceItemsEnc) throw new HttpError(404, "This case has no stored evidence (never added, removed, or deleted by retention).", "no_evidence");
  if (c.evidenceExpiresAt && c.evidenceExpiresAt <= new Date()) throw new HttpError(410, "The evidence has passed its retention date and can no longer be viewed. It is deleted by the next retention run.", "evidence_expired");
  const evidence = tryDecrypt(c.evidenceEnc);
  const items = tryDecrypt(c.evidenceItemsEnc);
  if (evidence === null && items === null) throw new HttpError(500, "The stored evidence could not be decrypted with the current key.", "decrypt_failed");
  await actor.log({ action: "case.evidence_view", subjectType: "Case", subjectId: c.id, after: { publicId: c.publicId, text: evidence !== null, items: items !== null }, reason: why });
  return { evidence, items, expiresAt: c.evidenceExpiresAt?.toISOString() ?? null };
}

export type CaseAction = "archive" | "unarchive" | "remove" | "restore";

const snap = (c: Case) => ({ status: c.status, archivedAt: c.archivedAt, removedAt: c.removedAt, removedReason: c.removedReason, contentStored: !!(c.evidenceEnc || c.evidenceItemsEnc) });

/** Single-case moderation. There is intentionally no bulk variant. */
export async function moderateCase(caseId: string, action: CaseAction, actor: Actor, reason: string | undefined | null): Promise<Case> {
  const why = requireReason(reason);
  const c = await loadCase(caseId);
  let data: Prisma.CaseUpdateInput;
  switch (action) {
    case "archive":
      if (c.status === "ARCHIVED") throw new HttpError(409, "This case is already archived.", "conflict");
      data = { status: "ARCHIVED", archivedAt: new Date() };
      break;
    case "unarchive":
      if (c.status !== "ARCHIVED") throw new HttpError(409, "This case is not archived.", "conflict");
      data = { status: c.submittedMarkedAt ? "USER_MARKED_SUBMITTED" : "PREPARED", archivedAt: null };
      break;
    case "remove":
      if (c.removedAt) throw new HttpError(409, "This case has already been removed.", "conflict");
      // Removal is destructive for the content: the encrypted evidence is erased, not hidden.
      data = { removedAt: new Date(), removedReason: why, evidenceEnc: null, evidenceItemsEnc: null, evidenceExpiresAt: null };
      break;
    case "restore":
      if (!c.removedAt) throw new HttpError(409, "This case is not removed.", "conflict");
      data = { removedAt: null, removedReason: null };
      break;
    default:
      throw new HttpError(400, "Unknown action.", "validation");
  }
  const u = await db.case.update({ where: { id: c.id }, data });
  await actor.log({ action: `case.${action}`, subjectType: "Case", subjectId: c.id, before: snap(c), after: snap(u), reason: why });
  return u;
}

/** Object-level rule shared by reporter actions: staff never act on an equal or higher role unless they are an OWNER. */
async function loadReporterFor(caseId: string, actor: Actor) {
  const c = await db.case.findUnique({ where: { id: caseId }, select: { id: true, reporter: true } });
  if (!c) throw new HttpError(404, "Case not found.", "not_found");
  const u = c.reporter;
  if (actor.role !== "OWNER" && ROLE_RANK[u.role] >= ROLE_RANK[actor.role]) throw new HttpError(403, "You cannot change an account with an equal or higher role.", "forbidden");
  return u;
}

export async function setReporterRestriction(caseId: string, restrict: boolean, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  const u = await loadReporterFor(caseId, actor);
  if (u.restrictReporting === restrict) throw new HttpError(409, restrict ? "Reporting is already disabled for this user." : "Reporting is already enabled for this user.", "conflict");
  await db.user.update({ where: { id: u.id }, data: { restrictReporting: restrict } });
  await actor.log({ action: restrict ? "user.restrict_reporting" : "user.unrestrict_reporting", subjectType: "User", subjectId: u.id, before: { restrictReporting: u.restrictReporting }, after: { restrictReporting: restrict, viaCase: caseId }, reason: why });
}

export async function addReporterRiskFlag(caseId: string, flagName: string, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  if (!(RISK_FLAGS as readonly string[]).includes(flagName)) throw new HttpError(400, "Unknown risk flag.", "validation");
  const u = await loadReporterFor(caseId, actor);
  if (u.riskFlags.includes(flagName)) throw new HttpError(409, "The reporter already has this risk flag.", "conflict");
  const after = [...u.riskFlags, flagName];
  await db.user.update({ where: { id: u.id }, data: { riskFlags: after } });
  await actor.log({ action: "user.risk_flag_add", subjectType: "User", subjectId: u.id, before: { riskFlags: u.riskFlags }, after: { riskFlags: after, viaCase: caseId }, reason: why });
}

/** A `to=YYYY-MM-DD` filter from a date input means "through the end of that day" (UTC). */
export function inclusiveTo(raw: string | undefined, d: Date | undefined): Date | undefined {
  return d && raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(d.getTime() + 86400_000 - 1) : d;
}

/** Builds an Actor from an adminRoute context. */
export function actorOf(ctx: { auth: { user: { id: string; role: Role } }; log: AuditLogger }): Actor {
  return { id: ctx.auth.user.id, role: ctx.auth.user.role, log: ctx.log };
}

// ——— Abuse reports (complaints from the public form) ———
export const ABUSE_STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const;
export const ABUSE_TYPES = ["case_misuse", "harassment", "content", "impersonation", "other", "team_finder", "team", "tournament"] as const;
export type AbuseStatus = (typeof ABUSE_STATUSES)[number];

export async function listAbuse(f: { status?: string; type?: string; from?: Date; to?: Date }, page: { skip: number; take: number }) {
  const where: Prisma.AbuseReportWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.type ? { subjectType: f.type } : {}),
    ...(f.from || f.to ? { createdAt: { gte: f.from, lte: f.to } } : {}),
  };
  const [rows, total] = await Promise.all([
    // The list never includes the complaint text or the contact address.
    db.abuseReport.findMany({ where, orderBy: { createdAt: "desc" }, skip: page.skip, take: page.take, select: { id: true, subjectType: true, subjectRef: true, status: true, createdAt: true, resolvedAt: true, reporterUserId: true } }),
    db.abuseReport.count({ where }),
  ]);
  return { rows, total };
}

/** Resolves a free-text reference from the public form to internal records, if it names a case id or a SteamID. */
export async function abuseLinks(subjectRef: string | null) {
  const ref = subjectRef ?? "";
  const caseIds = [...new Set((ref.toUpperCase().match(/CSP-[A-Z0-9]{6,16}/g) ?? []))].slice(0, 5);
  const steamIds = [...new Set(ref.match(/\b7656\d{13}\b/g) ?? [])].slice(0, 5);
  const [cases, users, casesAboutSteamId] = await Promise.all([
    caseIds.length ? db.case.findMany({ where: { publicId: { in: caseIds } }, select: { id: true, publicId: true, status: true, removedAt: true, reporterId: true } }) : [],
    steamIds.length ? db.user.findMany({ where: { steamId: { in: steamIds } }, select: { id: true, steamId: true, personaName: true } }) : [],
    steamIds.length ? db.case.groupBy({ by: ["targetSteamId"], where: { targetSteamId: { in: steamIds } }, _count: { _all: true } }) : [],
  ]);
  return { cases, users, steamIds, casesAboutSteamId: casesAboutSteamId.map((g) => ({ steamId: g.targetSteamId, count: g._count._all })) };
}

export async function resolveAbuse(id: string, actor: Actor, p: { status: AbuseStatus; resolution?: string | null }) {
  const r = await db.abuseReport.findUnique({ where: { id } });
  if (!r) throw new HttpError(404, "Abuse report not found.", "not_found");
  if (!(ABUSE_STATUSES as readonly string[]).includes(p.status)) throw new HttpError(400, "Unknown status.", "validation");
  const note = (p.resolution ?? "").trim().slice(0, 2000);
  if (p.status === "OPEN") {
    if (r.status === "OPEN") throw new HttpError(409, "This report is already open.", "conflict");
    const why = requireReason(note);
    const u = await db.abuseReport.update({ where: { id }, data: { status: "OPEN", resolvedAt: null, resolvedById: null } });
    await actor.log({ action: "abuse.reopen", subjectType: "AbuseReport", subjectId: id, before: { status: r.status, resolution: r.resolution }, after: { status: "OPEN" }, reason: why });
    return u;
  }
  if (r.status !== "OPEN") throw new HttpError(409, "This report is already closed. Reopen it first to change the outcome.", "conflict");
  if (note.length < 5) throw new HttpError(400, "A resolution note of at least 5 characters is required.", "reason_required");
  const u = await db.abuseReport.update({ where: { id }, data: { status: p.status, resolution: note, resolvedById: actor.id, resolvedAt: new Date() } });
  await actor.log({ action: p.status === "RESOLVED" ? "abuse.resolve" : "abuse.dismiss", subjectType: "AbuseReport", subjectId: id, before: { status: r.status }, after: { status: p.status, resolution: note }, reason: note.slice(0, 500) });
  return u;
}

// ——— Ban monitoring ———
const safe = async <T>(fn: () => Promise<T>): Promise<T | null> => { try { return await fn(); } catch { return null; } };

export const HEARTBEAT_STALE_MS = 2 * 60_000;

/** Every block is independently nullable: `null` means the figure could not be read, which is not the same as zero. */
export async function monitoringSnapshot(now = new Date()) {
  const pollMin = await safe(() => getSetting("limit.watchlist_poll_minutes"));
  const cutoff = new Date(now.getTime() - (pollMin ?? 360) * 60_000);
  const day = new Date(now.getTime() - 86400_000);
  const week = new Date(now.getTime() - 7 * 86400_000);
  const [items, overdue, neverChecked, oldest, newest, jobs, schedule, observations, notifAll, notif7d, failed, heartbeat, settings] = await Promise.all([
    safe(async () => {
      const g = await db.watchlistItem.groupBy({ by: ["source"], _count: { _all: true } });
      const n = (s: string) => g.find((x) => x.source === s)?._count._all ?? 0;
      const total = g.reduce((a, x) => a + x._count._all, 0);
      return { total, free: n("free"), enhanced: n("enhanced"), other: total - n("free") - n("enhanced") };
    }),
    safe(() => db.watchlistItem.count({ where: { OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: cutoff } }] } })),
    safe(() => db.watchlistItem.count({ where: { lastCheckedAt: null } })),
    safe(() => db.watchlistItem.findFirst({ where: { lastCheckedAt: { not: null } }, orderBy: { lastCheckedAt: "asc" }, select: { lastCheckedAt: true } }).then((r) => r?.lastCheckedAt ?? null)),
    safe(() => db.watchlistItem.findFirst({ where: { lastCheckedAt: { not: null } }, orderBy: { lastCheckedAt: "desc" }, select: { lastCheckedAt: true } }).then((r) => r?.lastCheckedAt ?? null)),
    safe(() => db.job.findMany({ where: { type: "watchlist.poll" }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, status: true, createdAt: true, runAt: true, finishedAt: true, attempts: true, lastError: true, result: true } })),
    safe(() => db.jobSchedule.findUnique({ where: { type: "watchlist.poll" } })),
    safe(() => db.banObservation.findMany({ where: { changes: { not: Prisma.AnyNull } }, orderBy: { observedAt: "desc" }, take: 20 })),
    safe(() => db.notification.groupBy({ by: ["channel", "status"], _count: { _all: true } })),
    safe(() => db.notification.groupBy({ by: ["channel", "status"], where: { createdAt: { gte: week } }, _count: { _all: true } })),
    safe(() => db.notification.findMany({ where: { status: "FAILED" }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, userId: true, type: true, channel: true, error: true, createdAt: true } })),
    safe(async () => {
      const row = await db.setting.findUnique({ where: { key: "worker.heartbeat" } });
      const v = row?.value as { at?: string; id?: string } | undefined;
      const at = v?.at && !Number.isNaN(Date.parse(v.at)) ? new Date(v.at) : null;
      return { at, id: typeof v?.id === "string" ? v.id : null, alive: !!at && now.getTime() - at.getTime() < HEARTBEAT_STALE_MS };
    }),
    safe(async () => ({
      pollMinutes: await getSetting("limit.watchlist_poll_minutes"),
      watchlistMax: await getSetting("limit.watchlist_max"),
      monitoringDays: await getSetting("premium.monitoring_days"),
      evidenceDays: await getSetting("retention.evidence_days"),
      archivedCaseDays: await getSetting("retention.archived_case_days"),
      watchlistEnabled: await getSetting("flag.watchlist"),
      emailEnabled: await getSetting("flag.email_notifications"),
      jobsPaused: await getSetting("flag.jobs_paused"),
    })),
  ]);
  const observations24h = await safe(() => db.banObservation.count({ where: { observedAt: { gte: day }, changes: { not: Prisma.AnyNull } } }));
  const flat = (g: typeof notifAll) => g?.map((x) => ({ channel: x.channel, status: x.status, count: x._count._all })) ?? null;
  return { now, cutoff, items, overdue, neverChecked, oldest, newest, jobs, schedule, observations, observations24h, notifications: flat(notifAll), notifications7d: flat(notif7d), failed, heartbeat, settings };
}

/** Manual poll trigger. The per-minute idempotency key makes repeated clicks harmless. */
export async function requestPoll(actor: Actor, now = new Date()): Promise<{ queued: boolean; jobId: string | null; key: string }> {
  const key = `manual:watchlist.poll:${now.toISOString().slice(0, 16)}`;
  const job = await enqueue("watchlist.poll", {}, { idempotencyKey: key });
  if (job) await actor.log({ action: "job.enqueue", subjectType: "Job", subjectId: job.id, after: { type: "watchlist.poll", idempotencyKey: key }, reason: "manual poll from ban monitoring" });
  return { queued: !!job, jobId: job?.id ?? null, key };
}
