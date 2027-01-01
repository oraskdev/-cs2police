import { startHealthMonitor } from "./health-monitor";
import { startEditorialReviews } from "./news-review";
import { startNewsTranslations } from "./news-translate";
import { randomUUID } from "node:crypto";
import type { Job, Prisma } from "@prisma/client";
import { db } from "../db";
import { flag } from "../settings";
import { env } from "../env";
import { logError } from "../usage";

export type Handler = (payload: Record<string, unknown>, job: Job) => Promise<Record<string, unknown> | void>;

const WORKER_ID = `w-${randomUUID().slice(0, 8)}`;

/** Enqueue with an optional idempotency key: the same key is never queued twice. */
export async function enqueue(type: string, payload: Record<string, unknown> = {}, opts: { runAt?: Date; idempotencyKey?: string; maxAttempts?: number } = {}): Promise<Job | null> {
  try {
    return await db.job.create({ data: { type, payload: payload as Prisma.InputJsonValue, runAt: opts.runAt ?? new Date(), idempotencyKey: opts.idempotencyKey, maxAttempts: opts.maxAttempts ?? 5 } });
  } catch (e) {
    if (opts.idempotencyKey && String(e).includes("Unique")) return null;
    throw e;
  }
}

/** Atomically claims one due job (FOR UPDATE SKIP LOCKED) so multiple workers never double-run it. */
async function claim(): Promise<Job | null> {
  const rows = await db.$queryRaw<Job[]>`
    UPDATE "Job" SET "status" = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${WORKER_ID}, "attempts" = "attempts" + 1
    WHERE "id" = (
      SELECT "id" FROM "Job"
      WHERE ("status" = 'QUEUED' AND "runAt" <= now()
        -- A draining worker knows only the preceding catalog. Reserve the scan for the
        -- release that scheduled it, then allow takeover after a rollback or failed boot.
        AND ("type" <> 'seo.indexnow' OR "idempotencyKey" IS NULL
          OR "idempotencyKey" NOT LIKE 'discovery:site:%'
          OR "idempotencyKey" = ${"discovery:site:" + env.commit}
          OR "runAt" <= (now() AT TIME ZONE 'UTC') - interval '5 minutes'))
         OR ("status" = 'RUNNING' AND "lockedAt" < now() - interval '15 minutes')
      ORDER BY "runAt" ASC LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;
  return rows[0] ?? null;
}

export async function runOne(handlers: Record<string, Handler>): Promise<boolean> {
  const job = await claim();
  if (!job) return false;
  const h = handlers[job.type];
  try {
    if (!h) throw new Error(`no handler for job type ${job.type}`);
    const result = await h((job.payload ?? {}) as Record<string, unknown>, job);
    await db.job.update({ where: { id: job.id }, data: { status: "DONE", finishedAt: new Date(), lastError: null, result: (result ?? {}) as Prisma.InputJsonValue } });
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    const dead = job.attempts >= job.maxAttempts;
    if (job.idempotencyKey?.startsWith("discovery:")) {
      const reason = msg.match(/(?:HTTP [45]\d\d|P\d{4}|timeout|permission|rate limit)/i)?.[0] ?? "submission failed";
      console.warn("Search discovery retry", JSON.stringify({ type: job.type, attempts: job.attempts, dead, reason }));
    }
    // Exponential backoff; after maxAttempts the job moves to the dead-letter state for manual retry.
    await db.job.update({ where: { id: job.id }, data: { status: dead ? "DEAD" : "QUEUED", lastError: msg, runAt: new Date(Date.now() + Math.min(3600, 30 * 2 ** job.attempts) * 1000), finishedAt: dead ? new Date() : null } });
    if (dead) void logError("job_dead", `${job.type}: ${msg}`);
  }
  return true;
}

/** Enqueues one job per due schedule; the per-slot idempotency key prevents duplicates across instances. */
export async function tickSchedules(): Promise<number> {
  const due = await db.jobSchedule.findMany({ where: { enabled: true, nextRunAt: { lte: new Date() } } });
  let n = 0;
  for (const s of due) {
    const slot = Math.floor(Date.now() / (s.intervalSec * 1000));
    const j = await enqueue(s.type, {}, { idempotencyKey: `sched:${s.type}:${slot}` });
    await db.jobSchedule.update({ where: { type: s.type }, data: { lastRunAt: new Date(), nextRunAt: new Date(Date.now() + s.intervalSec * 1000) } });
    if (j) n++;
  }
  return n;
}

export const DEFAULT_SCHEDULES: { type: string; intervalSec: number; description: string }[] = [
  { type: "metrics.players", intervalSec: 600, description: "Sample the CS2 concurrent player count from Steam" },
  { type: "watchlist.poll", intervalSec: 1800, description: "Re-read public ban records for watched accounts that are due" },
  { type: "news.fetch", intervalSec: 3600, description: "Fetch official CS2 announcements / patch notes from Steam" },
  { type: "notifications.deliver", intervalSec: 300, description: "Deliver pending opt-in notifications" },
  { type: "retention.cleanup", intervalSec: 86400, description: "Apply data-retention rules (evidence, analytics, caches)" },
  { type: "content.outdated", intervalSec: 86400, description: "Flag content and tool data that needs re-review" },
  { type: "alerts.check", intervalSec: 900, description: "Check error-rate thresholds and route alerts" },
  { type: "seo.indexnow", intervalSec: 3600, description: "Check public sitemaps hourly for edits and notify search engines" },
  { type: "seo.gsc_sitemaps", intervalSec: 86400, description: "Submit changed sitemaps to Google Search Console with a daily fallback" },
  { type: "prices.refresh", intervalSec: 1800, description: "Refresh CS2 item prices from the Skinport public price list" },
  { type: "inventory.leaderboard_refresh", intervalSec: 3600, description: "Re-value listed inventory leaderboard accounts (oldest first) and drop private or below-minimum ones" },
  { type: "esports.matches", intervalSec: 1800, description: "Refresh live, upcoming and recent pro CS2 matches from PandaScore (cached for the /esports pages)" },
  { type: "esports.tournaments", intervalSec: 21600, description: "Refresh running, upcoming and recent pro CS2 tournaments from PandaScore" },
  { type: "esports.teams", intervalSec: 21600, description: "Refresh team details and rosters from PandaScore for teams in stored matches" },
  { type: "seo.inspect", intervalSec: 7200, description: "SEO autopilot: Google URL Inspection for up to 30 sitemap URLs (key pages daily, then never-checked, not-indexed, stale)" },
  { type: "seo.audit", intervalSec: 43200, description: "SEO autopilot: live audit of every sitemap URL (status, noindex, canonical, title, description, H1)" },
  { type: "rewards.names", intervalSec: 300, description: "Check pilot accounts due for hourly Steam name verification" },
  { type: "seo.daily_search", intervalSec: 86400, description: "Refresh the private daily search summary using finalized Google Search Console data" },
  { type: "seo.autopilot", intervalSec: 21600, description: "SEO autopilot: build the action list from inspections, the audit and Search Console data; IndexNow and sitemap fixes" },
  { type: "giveaway.campaign", intervalSec: 60, description: "Schedule three monthly knife and glove draws and send opted-in invitations" },
  { type: "demo.cleanup", intervalSec: 3600, description: "Demo analysis: fail uploads stuck for over an hour and delete orphaned temporary demo files" },
  { type: "prices.snapshot", intervalSec: 3600, description: "Record today's price snapshot from the cached Skinport prices (once per UTC day; later runs are no-ops). Also queued after each refresh" },
  { type: "prices.alerts", intervalSec: 3600, description: "Evaluate users' price alerts against cached prices (also queued after each refresh; never calls a provider)" },
  { type: "catalog.import", intervalSec: 86400, description: "Import the vendored ByMykel skin and sticker catalogue into the database when its version changed" },
  { type: "inventory.discover", intervalSec: 900, description: "Discover public CS2 inventories from seed accounts and public friend lists (rate-limited, capped per day)" },
  { type: "notify.briefing", intervalSec: 900, description: "Send the opt-in daily briefing (email / push / in-app) once per user per local day at their chosen hour; skipped when nothing is new" },
  { type: "notify.training_reminders", intervalSec: 900, description: "Send opt-in training reminders at each user's local time, only if they have not trained today; at most once a day" },
  { type: "notify.match_reminders", intervalSec: 300, description: "Remind users before matches of teams they follow (stored PandaScore data only), once per match" },
  { type: "notify.prune", intervalSec: 86400, description: "Delete notification idempotency records older than 30 days" },
];

export async function ensureSchedules() {
  for (const s of DEFAULT_SCHEDULES) {
    await db.jobSchedule.upsert({ where: { type: s.type }, create: s, update: { description: s.description } });
  }
}

// Wait for the new release to serve traffic. Retain the regular schedules for admin changes.
async function scheduleDiscovery() {
  if (env.commit === "dev") return;
  // Old instances have still been polling 90 seconds after the new worker starts.
  const runAt = new Date(Date.now() + 180_000);
  const enabled = await db.jobSchedule.findMany({
    where: { enabled: true, type: { in: ["seo.indexnow", "seo.gsc_sitemaps"] } }, select: { type: true },
  });
  if (!enabled.length) return;
  const job = await enqueue("seo.indexnow", {}, { runAt, idempotencyKey: `discovery:site:${env.commit}` });
  console.info("Search discovery schedule", JSON.stringify({ queued: !!job, enabled: enabled.map((s) => s.type) }));
  if (enabled.some((s) => s.type === "seo.gsc_sitemaps")) {
    // A worker draining the previous release can treat a change batch as a daily job.
    // Recover only a proven no-op, keeping its original payload and idempotency key.
    const batches = { type: "seo.gsc_sitemaps", idempotencyKey: { startsWith: "discovery:", endsWith: ":google" } };
    const recovered = await db.job.updateMany({
      where: { ...batches, status: "DONE", attempts: 1, result: { path: ["skipped"], equals: "submitted less than a day ago" } },
      data: { status: "QUEUED", runAt, finishedAt: null, lockedAt: null, lockedBy: null },
    });
    const recent = await db.job.findFirst({
      where: batches, orderBy: { createdAt: "desc" },
      select: { status: true, finishedAt: true, attempts: true, result: true },
    });
    console.info("Search discovery Google job", JSON.stringify({ recovered: recovered.count, recent }));
  }
}

let started = false;
/** Polling loop. Honors the global pause switch; safe to run in several processes at once. */
export function startWorker(handlers: Record<string, Handler>, opts: { pollMs?: number } = {}) {
  if (started) return;
  started = true;
  const stopHealthMonitor = startHealthMonitor();
  const pollMs = opts.pollMs ?? 5000;
  let stopping = false;
  startNewsTranslations(() => stopping);
  startEditorialReviews(() => stopping);
  const beat = () => db.setting.upsert({ where: { key: "worker.heartbeat" }, create: { key: "worker.heartbeat", value: { at: new Date().toISOString(), id: WORKER_ID } }, update: { value: { at: new Date().toISOString(), id: WORKER_ID } } });
  // A long job (an inventory crawl pauses between accounts) must not make a live worker look dead: beat on a timer too.
  const timer = setInterval(() => { void beat().catch(() => {}); }, 20_000);
  timer.unref?.();
  const loop = async () => {
    try { await ensureSchedules(); await scheduleDiscovery(); } catch { console.warn("Could not initialize worker schedules"); }
    while (!stopping) {
      try {
        if (!(await flag("flag.jobs_paused"))) {
          await tickSchedules();
          let ran = 0;
          while (ran < 20 && (await runOne(handlers))) ran++;
        }
        await beat();
      } catch (e) {
        console.error(JSON.stringify({ level: "error", at: "worker", msg: e instanceof Error ? e.message : String(e) }));
      }
      await new Promise((r) => setTimeout(r, pollMs));
    }
  };
  void loop();
  process.once("SIGTERM", () => { stopping = true; stopHealthMonitor(); clearInterval(timer); });
}
