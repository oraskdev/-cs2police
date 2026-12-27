import { encrypt, decrypt } from "../crypto";
import { isSteamId64 } from "../steam/ids";
import { reportTargets, prepareDemoReport, TARGET_TTL } from "./report";
import { existsSync } from "node:fs";
import path from "node:path";
import type { DemoAnalysis, Prisma } from "@prisma/client";
import { db } from "../db";
import { getSetting } from "../settings";
import { HttpError } from "../session";
import { rateLimit } from "../ratelimit";
import { enqueue } from "../jobs/queue";
import { logError } from "../usage";
import { resultOf } from "../match-review";
import { analyzeDemo, ownMatchLine, type DemoResult } from "./analyze";
import { runParser, parserInstalled } from "./runner";
import { removeFile, saveUpload, sweepTmp, toPlainDemo } from "./storage";
import { DemoError, checkSize, cleanFileDate, cleanFileName, type DemoFormat } from "./validate";

/**
 * Demo analysis service: upload acceptance, the background job's state machine, private reads and deletion.
 *
 * States: queued → parsing → done | failed (and queued → failed). `done` and `failed` are final. Every transition is
 * a conditional update on the current state, so a job that runs twice, or a delete during parsing, cannot corrupt it.
 */

export const DEMO_STATUSES = ["queued", "parsing", "done", "failed"] as const;
export type DemoStatus = (typeof DEMO_STATUSES)[number];
const NEXT: Record<DemoStatus, DemoStatus[]> = { queued: ["parsing", "failed"], parsing: ["done", "failed"], done: [], failed: [] };
export function canTransition(from: string, to: string): boolean {
  return (NEXT[from as DemoStatus] ?? []).includes(to as DemoStatus);
}

/** Conditional state change. Returns false (and changes nothing) when the row is not in `from` any more. */
export async function transition(id: string, from: DemoStatus, to: DemoStatus, data: Prisma.DemoAnalysisUpdateManyMutationInput = {}): Promise<boolean> {
  if (!canTransition(from, to)) throw new Error(`invalid demo transition ${from} → ${to}`);
  const r = await db.demoAnalysis.updateMany({ where: { id, status: from }, data: { ...data, status: to } });
  return r.count === 1;
}

export const MAX_PENDING_PER_USER = 2;
export const STALE_AFTER_MS = 60 * 60_000;
const FORMAT_LABEL: Record<DemoFormat, string> = { dem: "none", gzip: "gzip", bzip2: "bzip2" };

export type DemoLimits = { enabled: boolean; reason: string | null; maxBytes: number; dailyCap: number; usedToday: number; pending: number };

export async function demoLimits(userId: string): Promise<DemoLimits> {
  const [flag, maxMb, dailyCap] = await Promise.all([getSetting("flag.demo_analysis"), getSetting("demo.max_upload_mb"), getSetting("demo.daily_cap")]);
  const [usedToday, pending] = await Promise.all([
    db.demoAnalysis.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } }),
    db.demoAnalysis.count({ where: { userId, status: { in: ["queued", "parsing"] } } }),
  ]);
  const base = { maxBytes: maxMb * 1_000_000, dailyCap, usedToday, pending };
  if (!flag) return { ...base, enabled: false, reason: "Demo analysis is switched off at the moment." };
  if (!parserInstalled()) return { ...base, enabled: false, reason: "Demo analysis is not available on this server." };
  if (usedToday >= dailyCap) return { ...base, enabled: false, reason: `You've analysed ${dailyCap} demos in the last 24 hours. Please try again later.` };
  if (pending >= MAX_PENDING_PER_USER) return { ...base, enabled: false, reason: "Please wait until your current demo has finished." };
  return { ...base, enabled: true, reason: null };
}

/** Accepts an upload from the request body (streamed to disk), creates the analysis and queues the parse job. */
export async function acceptUpload(user: { id: string }, req: Request): Promise<DemoAnalysis> {
  const rl = await rateLimit(`demo-upload:${user.id}`, 6, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many uploads. Please wait a while and try again.", "rate_limited");
  const limits = await demoLimits(user.id);
  if (!limits.enabled) throw new HttpError(limits.reason?.startsWith("Demo analysis is") ? 503 : 429, limits.reason ?? "Uploads are not available.", "demo_limit");
  const declared = req.headers.get("content-length");
  const sizeProblem = checkSize(declared === null ? null : Number(declared), limits.maxBytes);
  if (sizeProblem) throw new HttpError(413, sizeProblem, "too_large");

  let saved: Awaited<ReturnType<typeof saveUpload>>;
  try { saved = await saveUpload(req.body, limits.maxBytes); }
  catch (e) {
    if (e instanceof DemoError) throw new HttpError(e.code === "too_large" ? 413 : 400, e.message, e.code);
    throw e;
  }
  try {
    const row = await db.demoAnalysis.create({
      data: {
        userId: user.id, fileName: cleanFileName(req.headers.get("x-file-name")), sizeBytes: saved.size, compression: FORMAT_LABEL[saved.format],
        tmpPath: saved.path, fileModifiedAt: cleanFileDate(req.headers.get("x-file-modified")), status: "queued", progress: 5,
      },
    });
    await enqueue("demo.parse", { id: row.id }, { maxAttempts: 1, idempotencyKey: `demo.parse:${row.id}` });
    return row;
  } catch (e) {
    await removeFile(saved.path);
    throw e;
  }
}

async function fail(id: string, from: DemoStatus, message: string, tmp: (string | null | undefined)[]) {
  await transition(id, from, "failed", { error: message.slice(0, 300), finishedAt: new Date(), tmpPath: null, progress: 100 });
  for (const f of tmp) await removeFile(f);
}

/**
 * The background job (handler "demo.parse"). Never throws for a bad demo: the analysis is marked failed with a
 * readable reason instead, so user errors do not end up as dead jobs. Temp files are deleted in every outcome.
 */
export async function processDemo(id: string): Promise<Record<string, unknown>> {
  const row = await db.demoAnalysis.findUnique({ where: { id }, include: { user: { select: { steamId: true } } } });
  if (!row) return { skipped: "deleted" };
  if (row.status !== "queued") return { skipped: row.status };
  const upload = row.tmpPath;
  if (!(await getSetting("flag.demo_analysis"))) { await fail(id, "queued", "Demo analysis was switched off before your demo was processed. Please upload it again later.", [upload]); return { failed: "disabled" }; }
  if (!(await transition(id, "queued", "parsing", { startedAt: new Date(), progress: 15 }))) { return { skipped: "raced" }; }
  let plain: string | null = null;
  try {
    if (!upload || !existsSync(upload)) throw new DemoError("missing", "The uploaded file is no longer on the server (it was probably restarted). Please upload the demo again.");
    const [maxMb, timeoutSec, memMb] = await Promise.all([getSetting("demo.max_upload_mb"), getSetting("demo.parse_timeout_sec"), getSetting("demo.max_memory_mb")]);
    const format: DemoFormat = row.compression === "gzip" ? "gzip" : row.compression === "bzip2" ? "bzip2" : "dem";
    plain = await toPlainDemo(upload, format, Math.max(maxMb, 1000) * 1_000_000);
    await db.demoAnalysis.updateMany({ where: { id, status: "parsing" }, data: { progress: 35 } });
    const { raw, ms, peakMb } = await runParser(plain, { timeoutMs: timeoutSec * 1000, maxMemoryMb: memMb });
    // The file is no longer needed: delete it before the (pure, fast) statistics step.
    await removeFile(plain); if (plain !== upload) await removeFile(upload);
    await db.demoAnalysis.updateMany({ where: { id, status: "parsing" }, data: { progress: 80, tmpPath: null } });
    const slots = new Map<number,string>();
    const result = analyzeDemo(raw, row.user.steamId, (slot,key)=>slots.set(slot,key));
    const targets = reportTargets(result,slots,row.user.steamId);
    for (const player of result.players) player.reportable = player.slot !== undefined && !!targets[player.slot];
    if (result.rounds === 0) throw new DemoError("invalid", "No rounds were found in this demo (it may be a warm-up or practice recording).");
    const ok = await transition(id, "parsing", "done", {
      reportTargetsEnc: Object.keys(targets).length ? encrypt(JSON.stringify(targets)) : null,
      result: result as unknown as Prisma.InputJsonValue, map: result.map, rounds: result.rounds, scoreOwn: result.score?.you ?? null, scoreOpp: result.score?.opponents ?? null,
      ownFound: !!result.you, parseMs: ms, finishedAt: new Date(), progress: 100, tmpPath: null, error: null,
    });
    return { ok, rounds: result.rounds, ms, peakMb };
  } catch (e) {
    const known = e instanceof DemoError;
    if (!known) void logError("demo_parse", (e instanceof Error ? e.message : String(e)).slice(0, 300));
    await fail(id, "parsing", known ? e.message : "Something went wrong while reading this demo. Please try again later.", [upload, plain]);
    return { failed: known ? e.code : "internal" };
  } finally {
    await removeFile(plain); await removeFile(upload);
  }
}

/** Scheduled cleanup ("demo.cleanup"): fails analyses stuck for an hour and deletes orphaned temp files. */
export async function cleanupDemos(now = Date.now()): Promise<{ staleFailed: number; filesRemoved: number }> {
  await db.demoAnalysis.updateMany({where:{reportTargetsEnc:{not:null},finishedAt:{lte:new Date(now-TARGET_TTL)}},data:{reportTargetsEnc:null}});
  const stale = await db.demoAnalysis.findMany({ where: { status: { in: ["queued", "parsing"] }, createdAt: { lt: new Date(now - STALE_AFTER_MS) } }, select: { id: true, status: true, tmpPath: true } });
  let staleFailed = 0;
  for (const s of stale) {
    if (await transition(s.id, s.status as DemoStatus, "failed", { error: "Processing did not finish in time (the server may have restarted). Please upload the demo again.", finishedAt: new Date(now), tmpPath: null })) staleFailed++;
    await removeFile(s.tmpPath);
  }
  const live = await db.demoAnalysis.findMany({ where: { status: { in: ["queued", "parsing"] }, tmpPath: { not: null } }, select: { tmpPath: true } });
  const keep = new Set(live.map((l) => path.resolve(l.tmpPath!)));
  const filesRemoved = await sweepTmp(keep, 2 * 3600_000, now);
  return { staleFailed, filesRemoved };
}

// ——— private reads (always scoped to the caller) ———

export type DemoSummary = { id: string; status: string; progress: number; error: string | null; fileName: string; sizeBytes: number; map: string | null; rounds: number | null; scoreOwn: number | null; scoreOpp: number | null; ownFound: boolean; createdAt: string; finishedAt: string | null; matchRecordId: string | null };

export function summary(r: DemoAnalysis): DemoSummary {
  return { id: r.id, status: r.status, progress: r.progress, error: r.error, fileName: r.fileName, sizeBytes: r.sizeBytes, map: r.map, rounds: r.rounds, scoreOwn: r.scoreOwn, scoreOpp: r.scoreOpp, ownFound: r.ownFound, createdAt: r.createdAt.toISOString(), finishedAt: r.finishedAt?.toISOString() ?? null, matchRecordId: r.matchRecordId };
}

export async function listDemos(userId: string): Promise<DemoSummary[]> {
  const rows = await db.demoAnalysis.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map(summary);
}

export async function demoReportDraft(userId:string, id:string, slot:number) {
  const row = await db.demoAnalysis.findFirst({where:{id,userId,status:"done",finishedAt:{gt:new Date(Date.now()-TARGET_TTL)}},
    select:{reportTargetsEnc:true,result:true,user:{select:{steamId:true,restrictReporting:true,state:true}}}});
  if (!row?.reportTargetsEnc || !row.result || !isSteamId64(row.user.steamId) || row.user.restrictReporting || row.user.state !== "ACTIVE")
    throw new HttpError(404,"No report link available. Upload a recent demo using your Steam account.","not_found");
  const targets = JSON.parse(decrypt(row.reportTargetsEnc)) as Record<number,string>;
  const draft = prepareDemoReport(row.result as unknown as DemoResult,slot,targets);
  if (!draft || draft.id === row.user.steamId) throw new HttpError(404,"No verified target in this demo.","not_found");
  return draft;
}

/** One analysis of the caller. Another user's id is answered exactly like a missing one (404). */
export async function getDemo(userId: string, id: string): Promise<DemoSummary & { result: DemoResult | null; fileModifiedAt: string | null; matchRecordExists: boolean }> {
  const r = await db.demoAnalysis.findFirst({ where: { id, userId } });
  if (!r) throw new HttpError(404, "Analysis not found.", "not_found");
  const matchRecordExists = r.matchRecordId ? (await db.matchRecord.count({ where: { id: r.matchRecordId, userId } })) > 0 : false;
  return { ...summary(r), result: r.status === "done" ? (r.result as unknown as DemoResult) : null, fileModifiedAt: r.fileModifiedAt?.toISOString() ?? null, matchRecordExists };
}

export async function deleteDemo(userId: string, id: string): Promise<void> {
  const r = await db.demoAnalysis.findFirst({ where: { id, userId }, select: { id: true, tmpPath: true } });
  if (!r) throw new HttpError(404, "Analysis not found.", "not_found");
  await db.demoAnalysis.delete({ where: { id: r.id } });
  await removeFile(r.tmpPath);
}

export async function deleteAllDemos(userId: string): Promise<number> {
  const rows = await db.demoAnalysis.findMany({ where: { userId }, select: { tmpPath: true } });
  const n = await db.demoAnalysis.deleteMany({ where: { userId } });
  for (const r of rows) await removeFile(r.tmpPath);
  return n.count;
}

export const MATCH_MODES_FROM_DEMO = ["premier", "competitive", "wingman", "faceit", "scrim", "other"] as const;

/** Creates an After Match Review record from the uploader's own line in a finished analysis. */
export async function createMatchRecordFromDemo(userId: string, id: string, mode: (typeof MATCH_MODES_FROM_DEMO)[number]): Promise<{ matchRecordId: string }> {
  const r = await db.demoAnalysis.findFirst({ where: { id, userId } });
  if (!r) throw new HttpError(404, "Analysis not found.", "not_found");
  if (r.status !== "done" || !r.result) throw new HttpError(409, "The analysis has not finished.", "not_ready");
  if (r.matchRecordId && (await db.matchRecord.count({ where: { id: r.matchRecordId, userId } }))) throw new HttpError(409, "A match record already exists for this demo.", "exists");
  const line = ownMatchLine(r.result as unknown as DemoResult);
  if (!line) throw new HttpError(400, "Your Steam account was not found in this demo, so there is no line of yours to record.", "not_in_demo");
  if ((await db.matchRecord.count({ where: { userId } })) >= 500) throw new HttpError(400, "You can keep up to 500 matches. Delete older ones to add more.", "limit");
  const m = await db.matchRecord.create({
    data: {
      userId, playedAt: r.fileModifiedAt ?? r.createdAt, map: line.map, mode, result: resultOf(line.roundsWon, line.roundsLost),
      roundsWon: line.roundsWon, roundsLost: line.roundsLost, kills: line.kills, deaths: line.deaths, assists: line.assists,
      damage: line.damage, kastRounds: line.kastRounds, headshots: line.headshots, mistakes: [], notes: null, source: "demo",
    },
  });
  await db.demoAnalysis.update({ where: { id: r.id }, data: { matchRecordId: m.id } });
  return { matchRecordId: m.id };
}
