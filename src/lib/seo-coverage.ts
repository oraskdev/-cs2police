/**
 * Index coverage autopilot. Measures, for every URL our live sitemap lists, what Google's URL Inspection API says
 * about it, keeps a daily snapshot, and acts on it:
 *
 *  - inspection under a daily cap (300, or 1,000 above 1,500 sitemap URLs; Google allows 2,000/day/property),
 *    concurrency 2 with a pause, stopping cleanly on a quota error;
 *  - priority: never inspected → not indexed (oldest inspection first) → indexed and older than 14 days;
 *  - IndexNow resubmission of not-indexed URLs (production only, once per URL per 7 days, batched);
 *  - sitemap resubmission to Google after a run that found new sitemap URLs (throttled to once a day);
 *  - report-only detection of canonical conflicts, redirecting / non-200 sitemap URLs and robots / noindex blocks.
 *
 * Runs as the `seo.inspect` job (every 2 hours, see jobs/queue.ts). Stores public URLs and counts only.
 * Uses the Search Console module's auth and helpers (lib/admin/gsc.ts); never the Indexing API.
 */
import type { Prisma, SeoUrlStatus } from "@prisma/client";
import { db } from "./db";
import { gscClient, inspectUrl, submitSitemaps, type Inspection } from "./admin/gsc";
import { syncUrls } from "./seo-autopilot";
import { resubmitNotIndexed, type IndexNowResult } from "./seo-indexnow";

const DAY = 86_400_000;
export const COVERAGE_DAY_KEY = "seo.coverage.day";
/** Inspections per scheduled run (12 runs a day); the daily cap is the real limit. */
export const PER_RUN_MAX = 100;
export const NOT_INSPECTED = "Not inspected yet";

/** Daily inspection budget: 300 below 1,500 sitemap URLs, 1,000 otherwise (Google's quota is 2,000/day/property). */
export const dailyCap = (sitemapUrls: number) => (sitemapUrls < 1500 ? 300 : 1000);

export const isQuotaError = (msg: string) => /HTTP 429|quota|RESOURCE_EXHAUSTED|rate ?limit|too many requests/i.test(msg);
const isPermissionError = (msg: string) => /HTTP 403|permission/i.test(msg);
const utcDay = (d: Date) => d.toISOString().slice(0, 10);
const norm = (u: string | null | undefined) => (u ?? "").trim().replace(/\/+$/, "");

// ——————————————————————————— Prioritisation ———————————————————————————

type Pickable = Pick<SeoUrlStatus, "url" | "verdict" | "inspectedAt" | "inSitemap">;

/**
 * Pure: which URLs to inspect next. Tier 1: never inspected. Tier 2: not indexed, oldest inspection first (skipping
 * ones already inspected in the last 20 hours, so one day never spends quota twice on the same URL). Tier 3: indexed
 * and last inspected more than 14 days ago. URLs no longer in the sitemap are never picked.
 */
export function pickForInspection(rows: Pickable[], now: number, n: number): string[] {
  const age = (r: Pickable) => (r.inspectedAt ? now - r.inspectedAt.getTime() : Infinity);
  const tier = (r: Pickable): number | null => {
    if (!r.inSitemap) return null;
    if (!r.inspectedAt) return 1;
    if (r.verdict !== "PASS") return age(r) >= 20 * 3600_000 ? 2 : null;
    return age(r) > 14 * DAY ? 3 : null;
  };
  return rows
    .map((r) => ({ r, t: tier(r) }))
    .filter((x): x is { r: Pickable; t: number } => x.t !== null)
    .sort((a, b) => a.t - b.t || age(b.r) - age(a.r) || a.r.url.localeCompare(b.r.url))
    .slice(0, Math.max(0, n))
    .map((x) => x.r.url);
}

// ——————————————————————————— Daily budget ———————————————————————————

export type DayState = { day: string; used: number; cap: number; stopped?: string; stoppedAt?: string };

/** Pure: today's state, reset when the stored one is from another UTC day. */
export function dayState(stored: unknown, now: Date, cap: number): DayState {
  const s = stored as Partial<DayState> | null;
  const day = utcDay(now);
  if (!s || s.day !== day || typeof s.used !== "number") return { day, used: 0, cap };
  return { day, used: s.used, cap, ...(s.stopped ? { stopped: s.stopped, stoppedAt: s.stoppedAt } : {}) };
}

/** Pure: how many inspections this run may make. */
export const remainingBudget = (s: DayState, perRunMax: number) => (s.stopped ? 0 : Math.max(0, Math.min(perRunMax, s.cap - s.used)));

// ——————————————————————————— Inspection loop ———————————————————————————

export type InspectOutcome = { attempted: number; inspected: number; indexed: number; notIndexed: number; errors: number; stopped: null | { reason: "quota" | "permission"; message: string } };

/**
 * Inspects `urls` with at most `concurrency` (≤ 2) requests in flight and a pause after each. Stops every worker on
 * the first quota (429) or permission error. Other errors are counted and the loop goes on.
 */
export async function inspectAll(
  urls: string[],
  inspect: (url: string) => Promise<Inspection | null>,
  opts: { concurrency?: number; delayMs?: number; onResult?: (url: string, r: Inspection | null) => Promise<void>; onError?: (url: string, msg: string) => Promise<void> } = {},
): Promise<InspectOutcome> {
  const out: InspectOutcome = { attempted: 0, inspected: 0, indexed: 0, notIndexed: 0, errors: 0, stopped: null };
  const queue = [...urls];
  const pause = opts.delayMs ?? 500;
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined && !out.stopped; url = queue.shift()) {
      out.attempted++;
      try {
        const r = await inspect(url);
        out.inspected++;
        if (r?.verdict === "PASS") out.indexed++; else out.notIndexed++;
        await opts.onResult?.(url, r);
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        out.errors++;
        // Stop the other worker before anything else is awaited, so no further request starts after a quota error.
        if (isQuotaError(msg)) out.stopped ??= { reason: "quota", message: msg.slice(0, 200) };
        else if (isPermissionError(msg)) out.stopped ??= { reason: "permission", message: msg.slice(0, 200) };
        await opts.onError?.(url, msg);
      }
      if (pause > 0 && !out.stopped) await new Promise((res) => setTimeout(res, pause));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 2, 2)) }, worker));
  return out;
}

// ——————————————————————————— Aggregation and problems ———————————————————————————

type CovRow = Pick<SeoUrlStatus, "url" | "path" | "inSitemap" | "verdict" | "coverageState">;
export type CoverageCounts = { total: number; inspected: number; indexed: number; notIndexed: number; pctIndexed: number | null; counts: Record<string, number> };

export const stateOf = (r: Pick<SeoUrlStatus, "verdict" | "coverageState">) => r.coverageState ?? (r.verdict ? (r.verdict === "PASS" ? "Submitted and indexed" : r.verdict) : NOT_INSPECTED);

/** Pure: counts by coverage state over the URLs currently in the sitemap. % indexed is of inspected URLs. */
export function aggregateCoverage(rows: CovRow[]): CoverageCounts {
  const live = rows.filter((r) => r.inSitemap);
  const counts: Record<string, number> = {};
  for (const r of live) { const k = stateOf(r); counts[k] = (counts[k] ?? 0) + 1; }
  const inspected = live.filter((r) => r.verdict || r.coverageState).length;
  const indexed = live.filter((r) => r.verdict === "PASS").length;
  return { total: live.length, inspected, indexed, notIndexed: inspected - indexed, pctIndexed: inspected ? Math.round((indexed / inspected) * 1000) / 10 : null, counts };
}

export type ProblemKind = "canonical_conflict" | "redirect" | "non_200" | "robots_blocked" | "noindex";
export type Problem = { url: string; path: string; kind: ProblemKind; detail: string };
type ProbRow = Pick<SeoUrlStatus, "url" | "path" | "inSitemap" | "coverageState" | "indexingState" | "robotsTxtState" | "googleCanonical" | "userCanonical" | "httpStatus" | "noindex">;

export const PROBLEM_LABEL: Record<ProblemKind, string> = {
  canonical_conflict: "Google chose another canonical",
  redirect: "Sitemap URL redirects",
  non_200: "Sitemap URL is not HTTP 200",
  robots_blocked: "Blocked by robots.txt",
  noindex: "Blocked by noindex",
};

/**
 * Pure, report-only: problems on sitemap URLs.
 *  - canonical conflict: Google's canonical ≠ the URL while the page declares itself canonical;
 *  - redirect / non-200: from the live audit (GET with redirect: "manual") or Google's "Page with redirect" / "Not found";
 *  - robots / noindex blocks from Google or from our own audit.
 */
export function detectProblems(rows: ProbRow[]): Problem[] {
  const out: Problem[] = [];
  for (const r of rows) {
    if (!r.inSitemap) continue;
    const self = norm(r.url);
    if (r.googleCanonical && norm(r.userCanonical) === self && norm(r.googleCanonical) !== self) out.push({ url: r.url, path: r.path, kind: "canonical_conflict", detail: `Google uses ${r.googleCanonical} as the canonical.` });
    const cov = r.coverageState ?? "";
    if ((r.httpStatus !== null && r.httpStatus >= 300 && r.httpStatus < 400) || /page with redirect|redirect error/i.test(cov)) out.push({ url: r.url, path: r.path, kind: "redirect", detail: r.httpStatus && r.httpStatus >= 300 && r.httpStatus < 400 ? `Answers HTTP ${r.httpStatus}.` : `Google reports “${cov}”.` });
    else if ((r.httpStatus !== null && r.httpStatus !== 200) || /not found \(404\)|soft 404|server error|\(401\)|\(403\)/i.test(cov)) out.push({ url: r.url, path: r.path, kind: "non_200", detail: r.httpStatus !== null && r.httpStatus !== 200 ? `Answers HTTP ${r.httpStatus || "error"}.` : `Google reports “${cov}”.` });
    if (r.robotsTxtState === "DISALLOWED" || /blocked by robots\.txt/i.test(cov)) out.push({ url: r.url, path: r.path, kind: "robots_blocked", detail: "robots.txt disallows this URL." });
    if (r.noindex === true || r.indexingState === "BLOCKED_BY_META_TAG" || r.indexingState === "BLOCKED_BY_HTTP_HEADER" || /noindex/i.test(cov)) out.push({ url: r.url, path: r.path, kind: "noindex", detail: r.indexingState === "BLOCKED_BY_HTTP_HEADER" ? "An X-Robots-Tag header says noindex." : "The page carries a noindex robots tag." });
  }
  return out;
}

// ——————————————————————————— Plain-language explanations ———————————————————————————

export type Hint = { label: string; tone: "ok" | "warn" | "danger" | "info"; explain: string; fix: string };

const HINTS: { test: RegExp; hint: Hint }[] = [
  { test: /^submitted and indexed$|^indexed, not submitted/i, hint: { label: "Indexed", tone: "ok", explain: "Google has this page in its index and can show it in results.", fix: "Nothing to do. Keep the page useful and linked." } },
  { test: /indexed, though blocked by robots/i, hint: { label: "Indexed but blocked", tone: "warn", explain: "Google indexed the URL from links but may not read its content because robots.txt blocks it.", fix: "Allow the URL in robots.txt, or remove it from the sitemap if it should not be indexed." } },
  { test: /discovered - currently not indexed/i, hint: { label: "Discovered, not crawled", tone: "warn", explain: "Google knows the URL exists but has not crawled it yet. Common for new sites and deep pages: Google decides the page is not a priority yet.", fix: "Link to it from pages that are already indexed (home, hubs, related guides), keep it in the sitemap, and make sure it has unique, substantial content." } },
  { test: /crawled - currently not indexed/i, hint: { label: "Crawled, not indexed", tone: "warn", explain: "Google fetched the page and decided not to index it for now, usually because it looks thin or too similar to other pages.", fix: "Add unique, useful content (examples, data, answers), make it clearly different from similar pages, and link to it from indexed pages." } },
  { test: /unknown to google/i, hint: { label: "Unknown to Google", tone: "warn", explain: "Google has not seen this URL anywhere yet, not even in the sitemap it last read.", fix: "Make sure the sitemap is submitted and recently read, and link to the page from indexed pages. For a key page, use “Request indexing” once in Search Console." } },
  { test: /duplicate without user-selected canonical/i, hint: { label: "Duplicate, no canonical", tone: "danger", explain: "Google sees this page as a duplicate of another page and the page does not say which one is the original.", fix: "Add a self-referencing canonical, or point the canonical to the original; make near-duplicate pages clearly different." } },
  { test: /duplicate, google chose different canonical/i, hint: { label: "Google chose another canonical", tone: "danger", explain: "The page says it is the original, but Google decided a different URL is the canonical.", fix: "Make the content clearly distinct from the URL Google chose, or consolidate the two pages and redirect one to the other." } },
  { test: /alternate page with proper canonical/i, hint: { label: "Alternate (canonical elsewhere)", tone: "info", explain: "This URL points to another URL as canonical and Google respects that.", fix: "Expected for alternates. Remove the URL from the sitemap; the sitemap should list canonical URLs only." } },
  { test: /page with redirect/i, hint: { label: "Redirects", tone: "danger", explain: "The URL redirects to another URL, so Google indexes the target instead.", fix: "List the final URL in the sitemap instead of the redirecting one, and update internal links." } },
  { test: /redirect error/i, hint: { label: "Redirect error", tone: "danger", explain: "Google hit a redirect loop, a too-long chain or a bad redirect target.", fix: "Fix the redirect so it goes straight to a working page in one hop." } },
  { test: /not found \(404\)/i, hint: { label: "Not found (404)", tone: "danger", explain: "The URL answered 404 when Google fetched it.", fix: "Restore the page or remove the URL from the sitemap and internal links." } },
  { test: /soft 404/i, hint: { label: "Soft 404", tone: "danger", explain: "The page answers 200 but looks empty or like an error page to Google.", fix: "Give the page real content, or return a real 404/410 and drop it from the sitemap." } },
  { test: /server error/i, hint: { label: "Server error", tone: "danger", explain: "Google got a 5xx error when it fetched the page.", fix: "Check server logs and uptime for this URL; re-inspect once it answers 200 reliably." } },
  { test: /blocked by robots\.txt/i, hint: { label: "Blocked by robots.txt", tone: "danger", explain: "robots.txt forbids Google from crawling this URL.", fix: "Allow it in robots.txt, or remove it from the sitemap if it should stay private." } },
  { test: /noindex/i, hint: { label: "Excluded by noindex", tone: "danger", explain: "The page tells search engines not to index it.", fix: "Remove the noindex tag if the page should rank, otherwise remove it from the sitemap." } },
  { test: /\(401\)|\(403\)|unauthorized|forbidden/i, hint: { label: "Access denied", tone: "danger", explain: "Google was refused access (401/403).", fix: "Public pages must answer without login; otherwise remove them from the sitemap." } },
  { test: /^not inspected yet$/i, hint: { label: "Not inspected yet", tone: "info", explain: "The coverage job has not asked Google about this URL yet.", fix: "Nothing to do: it is picked first in the next runs, within the daily quota." } },
];

const FALLBACK: Hint = { label: "Other", tone: "info", explain: "Google reported a state this page does not explain yet.", fix: "Open the URL in Search Console → URL Inspection for details." };

/** Pure: plain-language label, explanation and fix hint for a Search Console coverage state. */
export function coverageHint(state: string | null | undefined): Hint {
  const s = (state ?? NOT_INSPECTED).trim();
  return HINTS.find((h) => h.test.test(s))?.hint ?? { ...FALLBACK, label: s.slice(0, 60) || FALLBACK.label };
}

// ——————————————————————————— The run ———————————————————————————

export type CoverageRun = {
  at: string; trigger: "schedule" | "manual"; skipped?: string; source?: "live" | "generated"; sitemapUrls?: number; newUrls?: number;
  cap?: number; usedToday?: number; attempted?: number; inspected?: number; indexed?: number; notIndexed?: number; errors?: number;
  stopped?: string; sitemapResubmitted?: boolean; indexNow?: Pick<IndexNowResult, "skipped" | "submitted" | "error">; problems?: number;
};

async function log(kind: string, detail: string, opts: { ok?: boolean; count?: number; at?: Date } = {}) {
  await db.seoCoverageLog.create({ data: { kind, detail: detail.slice(0, 1000), ok: opts.ok ?? true, count: opts.count ?? 0, ...(opts.at ? { at: opts.at } : {}) } });
}

/** Upserts today's snapshot from the current URL table. */
export async function writeSnapshot(now = new Date()): Promise<CoverageCounts> {
  const rows = await db.seoUrlStatus.findMany({ where: { inSitemap: true }, select: { url: true, path: true, inSitemap: true, verdict: true, coverageState: true } });
  const c = aggregateCoverage(rows);
  const data = { total: c.total, inspected: c.inspected, indexed: c.indexed, counts: c.counts as Prisma.InputJsonValue };
  await db.seoCoverageSnapshot.upsert({ where: { day: utcDay(now) }, create: { day: utcDay(now), ...data }, update: data });
  return c;
}

export async function runCoverage(opts: { trigger?: "schedule" | "manual"; now?: Date; perRunMax?: number; delayMs?: number; concurrency?: number } = {}): Promise<CoverageRun> {
  const now = opts.now ?? new Date();
  const trigger = opts.trigger ?? "schedule";
  const run: CoverageRun = { at: now.toISOString(), trigger };
  const c = await gscClient();
  if (!c) return { ...run, skipped: "Search Console is not configured" };

  const sync = await syncUrls();
  Object.assign(run, { source: sync.source, sitemapUrls: sync.total, newUrls: sync.added });
  const stored = await db.setting.findUnique({ where: { key: COVERAGE_DAY_KEY } });
  const state = dayState(stored?.value ?? null, now, dailyCap(sync.total));
  const budget = remainingBudget(state, Math.max(1, Math.min(opts.perRunMax ?? PER_RUN_MAX, state.cap)));

  if (budget > 0) {
    const rows = await db.seoUrlStatus.findMany({ select: { url: true, verdict: true, inspectedAt: true, inSitemap: true } });
    const pick = pickForInspection(rows, now.getTime(), budget);
    const res = await inspectAll(pick, (url) => inspectUrl(c, url), {
      concurrency: opts.concurrency ?? 2, delayMs: opts.delayMs,
      onResult: async (url, r) => {
        await db.seoUrlStatus.update({
          where: { url },
          data: {
            verdict: r?.verdict ?? null, coverageState: r?.coverageState ?? null, indexingState: r?.indexingState ?? null, robotsTxtState: r?.robotsTxtState ?? null,
            pageFetchState: r?.pageFetchState ?? null, googleCanonical: r?.googleCanonical ?? null, userCanonical: r?.userCanonical ?? null,
            lastCrawlAt: r?.lastCrawlTime ? new Date(r.lastCrawlTime) : null, inspectedAt: new Date(), inspectError: null,
          },
        });
      },
      // A quota refusal is not an inspection: keep the URL's place in the queue (inspectedAt unchanged).
      onError: async (url, msg) => { await db.seoUrlStatus.update({ where: { url }, data: { inspectError: msg, ...(isQuotaError(msg) ? {} : { inspectedAt: new Date() }) } }); },
    });
    state.used += res.attempted;
    if (res.stopped) { state.stopped = res.stopped.reason; state.stoppedAt = new Date().toISOString(); }
    Object.assign(run, { attempted: res.attempted, inspected: res.inspected, indexed: res.indexed, notIndexed: res.notIndexed, errors: res.errors });
    if (res.attempted) await log("run", `${trigger === "manual" ? "Manual run" : "Scheduled run"}: inspected ${res.inspected} URL(s) (${res.indexed} indexed, ${res.notIndexed} not indexed${res.errors ? `, ${res.errors} error(s)` : ""}). Used ${state.used} of ${state.cap} today.`, { ok: !res.errors, count: res.inspected });
    if (res.stopped) {
      run.stopped = `${res.stopped.reason}: ${res.stopped.message}`;
      await log(res.stopped.reason === "quota" ? "quota_stop" : "error", res.stopped.reason === "quota" ? `Google quota reached; stopped for today after ${res.attempted} request(s). ${res.stopped.message}` : `Search Console refused access; stopped for today. ${res.stopped.message}`, { ok: false });
      console.warn(JSON.stringify({ level: "warn", at: "seo.coverage", msg: `stopped: ${res.stopped.reason}`, attempted: res.attempted }));
    }
    await db.setting.upsert({ where: { key: COVERAGE_DAY_KEY }, create: { key: COVERAGE_DAY_KEY, value: state as unknown as Prisma.InputJsonValue }, update: { value: state as unknown as Prisma.InputJsonValue } });
  } else if (trigger === "manual") {
    await log("run", state.stopped ? "Manual run: skipped, Google quota was reached earlier today." : `Manual run: skipped, today's inspection budget (${state.cap}) is used up.`, { ok: true });
  }
  Object.assign(run, { cap: state.cap, usedToday: state.used });

  // (b) New sitemap URLs: tell Google (submitSitemaps("auto") itself runs at most once a day).
  if (sync.added > 0) {
    const r = await submitSitemaps("auto").catch((e: unknown) => ({ skipped: e instanceof Error ? e.message : "failed" }));
    run.sitemapResubmitted = !("skipped" in r) && r.submitted.length > 0;
    await log("sitemap", "skipped" in r ? `${sync.added} new sitemap URL(s); sitemap resubmission skipped (${r.skipped}).` : `${sync.added} new sitemap URL(s); resubmitted ${r.submitted.length} sitemap(s) to Google${r.failed.length ? `, ${r.failed.length} failed` : ""}.`, { ok: !("failed" in r) || r.failed.length === 0, count: sync.added });
  }

  // (a) IndexNow for not-indexed URLs (production only, 7-day throttle per URL, batched; logs itself).
  const ix = await resubmitNotIndexed({ now, source: "coverage job" }).catch((e: unknown) => ({ submitted: 0, error: e instanceof Error ? e.message : "failed" }) as IndexNowResult);
  run.indexNow = { skipped: ix.skipped, submitted: ix.submitted, error: ix.error };

  // (c) Report-only problems: log when the picture changes.
  const probRows = await db.seoUrlStatus.findMany({ where: { inSitemap: true }, select: { url: true, path: true, inSitemap: true, coverageState: true, indexingState: true, robotsTxtState: true, googleCanonical: true, userCanonical: true, httpStatus: true, noindex: true } });
  const problems = detectProblems(probRows);
  run.problems = problems.length;
  const summary = problemSummary(problems);
  const lastProblems = await db.seoCoverageLog.findFirst({ where: { kind: "problems" }, orderBy: { at: "desc" } });
  if ((lastProblems?.detail ?? "No problems detected.") !== summary) await log("problems", summary, { ok: problems.length === 0, count: problems.length });

  await writeSnapshot(now);
  return run;
}

/** Pure: one stable sentence describing detected problems (used to log only changes). */
export function problemSummary(problems: Problem[]): string {
  if (!problems.length) return "No problems detected.";
  const by = new Map<ProblemKind, string[]>();
  for (const p of problems) by.set(p.kind, [...(by.get(p.kind) ?? []), p.path]);
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, paths]) => `${PROBLEM_LABEL[k]}: ${paths.length} (${paths.sort().slice(0, 5).join(", ")}${paths.length > 5 ? " …" : ""})`).join("; ");
}

// ——————————————————————————— Admin overview ———————————————————————————

export type CoverageOverview = {
  configured: boolean;
  current: CoverageCounts;
  snapshots: { day: string; total: number; inspected: number; indexed: number }[];
  rows: Pick<SeoUrlStatus, "url" | "path" | "verdict" | "coverageState" | "lastCrawlAt" | "inspectedAt" | "googleCanonical" | "userCanonical" | "httpStatus" | "indexNowAt">[];
  problems: Problem[];
  log: { id: string; at: Date; kind: string; ok: boolean; count: number; detail: string }[];
  today: DayState;
};

export async function coverageOverview(): Promise<CoverageOverview> {
  const [client, rows, snaps, logs, day] = await Promise.all([
    gscClient(),
    db.seoUrlStatus.findMany({ where: { inSitemap: true }, orderBy: { path: "asc" } }),
    db.seoCoverageSnapshot.findMany({ orderBy: { day: "desc" }, take: 90 }),
    db.seoCoverageLog.findMany({ orderBy: { at: "desc" }, take: 50 }),
    db.setting.findUnique({ where: { key: COVERAGE_DAY_KEY } }),
  ]);
  const current = aggregateCoverage(rows);
  return {
    configured: !!client,
    current,
    snapshots: snaps.reverse().map((s) => ({ day: s.day, total: s.total, inspected: s.inspected, indexed: s.indexed })),
    rows: rows.map((r) => ({ url: r.url, path: r.path, verdict: r.verdict, coverageState: r.coverageState, lastCrawlAt: r.lastCrawlAt, inspectedAt: r.inspectedAt, googleCanonical: r.googleCanonical, userCanonical: r.userCanonical, httpStatus: r.httpStatus, indexNowAt: r.indexNowAt })),
    problems: detectProblems(rows),
    log: logs,
    today: dayState(day?.value ?? null, new Date(), dailyCap(current.total)),
  };
}

