import { z } from "zod";
import { Prisma, type Job, type JobSchedule } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../session";
import { SETTING_DEFAULTS, getAllSettings, getSetting, invalidateSettings, type SettingKey } from "../settings";
import { enqueue } from "../jobs/queue";
import { getTool } from "@/tools/registry";
import type { Actor } from "./content";
import { PLANNED_LOCALES } from "./content";

export type { Actor };

// ——————————————————————————— Settings ———————————————————————————
export const SETTING_GROUPS = [
  { id: "flags", title: "Feature flags & emergency kill switches", lead: "Each switch takes effect within about 15 seconds on every instance (settings cache)." },
  { id: "commerce", title: "Commerce & payment options", lead: "Prices are in US cents. Currency codes are the payment provider's ticker codes." },
  { id: "abuse", title: "Anti-abuse thresholds", lead: "Server-enforced limits for reporting, lookups and the watchlist." },
  { id: "retention", title: "Retention", lead: "Applied by the daily retention.cleanup job." },
  { id: "locales", title: "Locale availability", lead: "Only enabled locales are indexable and included in sitemaps." },
  { id: "brand", title: "Brand & navigation", lead: "Text shown across the public site." },
  { id: "analytics", title: "Analytics & consent", lead: "First-party, cookieless analytics. Do Not Track and Global Privacy Control are always honoured." },
  { id: "alerts", title: "Alerts routing", lead: "Where the alerts.check job sends notifications." },
  { id: "legal", title: "Legal documents", lead: "Date shown as “last updated” on the legal pages." },
  { id: "ai", title: "AI coach spending", lead: "Hard limits checked before every AI request. Costs are estimates from token counts and the published list prices in src/lib/coach.ts." },
  { id: "demo", title: "Demo analysis limits", lead: "Server-side CS2 demo parsing. Each parse runs in its own process with these hard limits; the uploaded file is deleted straight after." },
  { id: "managed", title: "Managed elsewhere", lead: "Stored as settings but edited from their own module." },
] as const;
export type SettingGroupId = (typeof SETTING_GROUPS)[number]["id"];

type Editor = "boolean" | "int" | "text" | "textarea" | "list" | "json";
type Meta = { group: SettingGroupId; label: string; help: string; editor: Editor; schema: z.ZodType; unit?: string; min?: number; max?: number; managedAt?: string; secretish?: boolean };

const int = (min: number, max: number) => z.number({ error: "must be a number" }).int("must be a whole number").min(min, `must be at least ${min}`).max(max, `must be at most ${max}`);
const bool = z.boolean({ error: "must be true or false" });
const flagMeta = (label: string, help: string, group: SettingGroupId = "flags"): Meta => ({ group, label, help, editor: "boolean", schema: bool });
const intMeta = (group: SettingGroupId, label: string, help: string, min: number, max: number, unit?: string): Meta => ({ group, label, help, editor: "int", schema: int(min, max), min, max, unit });
const email = z.string().trim().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "must be an email address");

export const ALERT_WEBHOOK_HOSTS = ["discord.com", "hooks.slack.com"];
const webhook = z.string().trim().max(500).refine((v) => {
  if (v === "") return true;
  try { const u = new URL(v); return u.protocol === "https:" && ALERT_WEBHOOK_HOSTS.includes(u.hostname) && !u.username && !u.password; } catch { return false; }
}, `must be empty or an https:// URL on ${ALERT_WEBHOOK_HOSTS.join(" or ")}`);

const KNOWN_LOCALES = ["en", ...PLANNED_LOCALES] as string[];

export const SETTING_META: Record<SettingKey, Meta> = {
  "flag.coach": flagMeta("AI coach", "Off: the AI coach answers no new questions. Match review keeps working (it does not use AI)."),
  "coach.daily_budget_cents": intMeta("ai", "Daily AI budget (all users)", "Estimated spend per UTC day across all coach requests. Once reached, the coach pauses until tomorrow.", 0, 100_000, "US cents"),
  "coach.monthly_budget_cents": intMeta("ai", "Monthly AI budget (all users)", "Estimated spend per calendar month. Once reached, the coach pauses until next month.", 0, 1_000_000, "US cents"),
  "coach.per_user_daily": intMeta("ai", "Coach questions per user per day", "Answers served from the cache do not count.", 0, 200, "questions"),
  "coach.model_simple": { group: "ai", label: "Model for short questions", help: "Anthropic model id used for short questions (economical).", editor: "text", schema: z.string().trim().min(3).max(80) },
  "coach.model_complex": { group: "ai", label: "Model for full reviews", help: "Anthropic model id used for weekly reviews and longer questions.", editor: "text", schema: z.string().trim().min(3).max(80) },
  "coach.model_fallback": { group: "ai", label: "Fallback model (OpenAI)", help: "OpenAI model id used only if the Anthropic request fails.", editor: "text", schema: z.string().trim().min(3).max(80) },
  "flag.demo_analysis": flagMeta("Demo analysis uploads", "Off: no new demo uploads are accepted and queued demos are not parsed (they fail with a notice). Existing analyses stay readable and deletable."),
  "demo.max_upload_mb": intMeta("demo", "Demo upload size limit", "Largest demo file accepted, compressed or not. Uploads stream to the server's temp disk and are deleted right after parsing.", 1, 2000, "MB"),
  "demo.daily_cap": intMeta("demo", "Demo uploads per user per day", "Rolling 24 hours, counted per account.", 0, 100, "uploads"),
  "demo.parse_timeout_sec": intMeta("demo", "Demo parse time limit", "The parser process is killed after this long and the analysis fails with a notice.", 10, 900, "seconds"),
  "demo.max_memory_mb": intMeta("demo", "Demo parser memory limit", "Heap (anonymous) memory of the parser process. It is killed above this. The demo file itself is memory-mapped and not counted.", 128, 8000, "MB"),
  "flag.reporting": flagMeta("Report assistant", "Off: the report assistant stops preparing or saving cases; existing cases stay readable."),
  "flag.premium_checkout": flagMeta("Premium checkout (live payments)", "Off: no new orders or invoices can be created. Keep off until live payments and the legal review are approved."),
  "flag.watchlist": flagMeta("Watchlist & ban monitoring", "Off: the watchlist.poll job skips its run and no ban-change notifications are created."),
  "flag.email_notifications": flagMeta("Email notifications", "Off: notifications are shown in the dashboard only; no email is sent."),
  "flag.news_auto_publish": flagMeta("Auto-publish validated AI news drafts", "Off (recommended): every AI draft waits in the review queue for a human. On: drafts that pass the validator publish without review."),
  "flag.ai_drafts": flagMeta("AI news drafts", "Off: news.fetch still stores official posts but no AI draft job is queued."),
  "flag.inventory_lookup": flagMeta("Inventory tools", "Kill switch. Off: the inventory value and lookup tools return 404 from their API, the leaderboard pages return 404, and the price refresh and leaderboard jobs make no outbound requests."),
  "flag.inventory_discovery": flagMeta("Inventory discovery crawl", "Pause switch. Off: the inventory.discover job does nothing. Lookups and the refresh of already listed accounts continue."),
  "giveaway.social_joined": intMeta("abuse", "Giveaway: joined on social channels", "Your own count of people who joined the giveaway on your social channels. Added to the on-site entries in the counter on the giveaway page, which is then labelled “Joined”. The draw and the admin entry list still use on-site entries only. 0 shows on-site entries alone.", 0, 100_000_000, "people"),
  "inventory.min_value_cents": intMeta("abuse", "Leaderboard minimum value", "Accounts below this estimated value are not listed and are dropped at the next refresh.", 0, 100_000_000, "US cents"),
  "prices.history_min_cents": intMeta("retention", "Price history: per-item minimum price", "Daily per-item price rows are stored for items worth at least this much, plus every item a user follows (wishlist, portfolio, alert). All items are still kept in the compressed daily archive. Lower it only if database space allows (~240 bytes per item per day).", 0, 1_000_000, "US cents"),
  "inventory.crawl_max_depth": intMeta("abuse", "Discovery: maximum depth", "How many friend-list hops from a seed account the discovery crawl may go. 0 values seeds only.", 0, 5, "hops"),
  "inventory.crawl_per_run": intMeta("abuse", "Discovery: accounts per run", "Maximum accounts processed per run of inventory.discover (every 15 minutes) and per run of the leaderboard refresh (hourly).", 1, 200, "accounts"),
  "inventory.crawl_delay_ms": intMeta("abuse", "Discovery: delay between Steam requests", "Pause after each account and between inventory pages. Kept slow on purpose.", 1000, 60_000, "ms"),
  "inventory.crawl_daily_cap": intMeta("abuse", "Discovery: daily Steam request cap", "Inventory and friend-list requests per UTC day, shared by discovery and the leaderboard refresh. Both stop for the day when it is reached.", 0, 50_000, "requests / day"),
  "inventory.crawl_queue_cap": intMeta("abuse", "Discovery: queue size cap", "No new accounts are queued once the discovery queue holds this many rows.", 0, 1_000_000, "rows"),
  "flag.faceit": flagMeta("FACEIT integration", "Off: FACEIT data is never requested, even if an API key is configured."),
  "flag.leetify": flagMeta("Leetify match data", "Off: Leetify is never contacted and player lookups show Steam data only. The Trust Score then uses Steam signals alone."),
  "flag.discord": flagMeta("Discord distribution", "Off: Discord bot features are disabled, even if credentials are configured."),
  "flag.telegram": flagMeta("Telegram distribution", "Off: Telegram bot features are disabled, even if credentials are configured."),
  "flag.gsc": flagMeta("Google Search Console API", "Off: the admin SEO page never calls the Search Console API (cached results are not shown either), even if a service account is configured."),
  "flag.signups": flagMeta("New sign-ups", "Off: new accounts cannot be created; existing users can still sign in."),
  "flag.maintenance": flagMeta("Maintenance mode", "On: the public site shows a maintenance notice. This is the emergency stop for the whole site."),
  "flag.jobs_paused": flagMeta("Pause all background jobs", "On: the worker claims no jobs and enqueues no schedules (heartbeat continues). Also available on Jobs & workers."),
  "flag.analytics": flagMeta("First-party analytics collection", "Off: page views and events are not recorded at all. No cookies are used either way.", "analytics"),
  "price.enhanced_report_cents": intMeta("commerce", "Enhanced report price", "Charged per enhanced report. Applies to new orders only.", 100, 5000, "US cents"),
  "payments.currencies": { group: "commerce", label: "Accepted pay currencies", help: "Lowercase provider ticker codes, one per line. At least one.", editor: "list", schema: z.array(z.string().regex(/^[a-z0-9]{2,12}$/, "codes are 2–12 lowercase letters/digits")).min(1, "at least one currency").max(40).refine((a) => new Set(a).size === a.length, "duplicate codes") },
  "premium.monitoring_days": intMeta("commerce", "Enhanced monitoring length", "Days of monitoring granted by an enhanced report.", 1, 730, "days"),
  "limit.cases_per_day": intMeta("abuse", "Cases per user per day", "Maximum prepared cases per account per day.", 1, 200),
  "limit.cases_per_target_days": intMeta("abuse", "Repeat-target cooldown", "Days before the same user may prepare another case about the same Steam account.", 1, 90, "days"),
  "limit.lookups_per_minute": intMeta("abuse", "Profile lookups per minute", "Per-client rate limit for Steam lookups.", 1, 600),
  "limit.watchlist_max": intMeta("abuse", "Watchlist size (free)", "Maximum watched accounts per user.", 1, 500),
  "limit.watchlist_poll_minutes": intMeta("abuse", "Watchlist poll interval", "Minimum minutes between ban re-checks of one account. Kept slow on purpose.", 60, 10_080, "minutes"),
  "retention.evidence_days": intMeta("retention", "Evidence retention", "Encrypted case evidence is erased after this many days.", 1, 365, "days"),
  "retention.pageviews_days": intMeta("retention", "Analytics retention", "Page views and events older than this are deleted.", 30, 800, "days"),
  "retention.cache_minutes": intMeta("retention", "Steam profile cache", "Minutes a fetched public profile may be served from cache.", 1, 1440, "minutes"),
  "retention.archived_case_days": intMeta("retention", "Archived case retention", "Archived cases are deleted after this many days.", 30, 3650, "days"),
  "seo.auto_apply": { ...flagMeta("SEO autopilot: apply title changes automatically", "On: the autopilot applies vetted AI title/description suggestions for low click-through pages (capped per week, one change per page at a time). Each change is measured for 28 days and rolled back automatically if click-through clearly falls. Off: suggestions wait for review at /admin/seo/changes."), managedAt: "/admin/seo/changes" },
  "seo.auto_apply_per_week": { ...intMeta("flags", "SEO autopilot: automatic changes per week", "Upper bound on automatic title/description changes in any 7-day window.", 0, 20, "changes"), managedAt: "/admin/seo/changes" },
  "locales.enabled": { group: "locales", label: "Enabled locales", help: `One code per line. English is always required. Known: ${KNOWN_LOCALES.join(", ")}.`, editor: "list", schema: z.array(z.string().refine((v) => KNOWN_LOCALES.includes(v), "unknown locale code")).min(1).refine((a) => a.includes("en"), "“en” must stay enabled").refine((a) => new Set(a).size === a.length, "duplicate codes") },
  "brand.tagline": { group: "brand", label: "Tagline", help: "Short brand line (max 80 characters).", editor: "text", schema: z.string().trim().min(1, "cannot be empty").max(80) },
  "brand.contact_email": { group: "brand", label: "Public contact email", help: "Shown on contact and legal pages.", editor: "text", schema: email },
  "nav.announcement": { group: "brand", label: "Announcement bar text", help: "Plain text, max 200 characters. Empty hides the bar.", editor: "text", schema: z.string().trim().max(200).refine((v) => !/[<>]/.test(v), "plain text only") },
  "copy.report_disclaimer_title": { group: "brand", label: "Report disclaimer title", help: "Heading of the red box under the CS2 Report Agent. Shows on the report page within about 15 seconds.", editor: "text", schema: z.string().trim().min(3, "too short").max(120) },
  "copy.report_disclaimer_body": { group: "brand", label: "Report disclaimer text", help: "The wording of the red disclaimer under the CS2 Report Agent. Line breaks are kept.", editor: "textarea", schema: z.string().trim().min(10, "too short").max(4000) },
  "tools.overrides": { group: "managed", label: "Tool overrides", help: "Per-tool disable switch, maintenance notice and featured order.", editor: "json", managedAt: "/admin/tools", schema: z.record(z.string().regex(/^[a-z0-9-]{2,80}$/), z.object({ disabled: z.boolean().optional(), notice: z.string().max(300).optional(), featuredOrder: z.number().int().min(1).max(999).optional() }).strict()) },
  "alerts.webhook_url": { group: "alerts", label: "Alert webhook URL", help: `https only, on ${ALERT_WEBHOOK_HOSTS.join(" or ")}. Empty disables webhook alerts. The stored URL is shown masked.`, editor: "text", schema: webhook, secretish: true },
  "alerts.email": { group: "alerts", label: "Alert email", help: "Empty disables email alerts. Requires a configured email provider.", editor: "text", schema: z.union([z.literal(""), email]) },
  "alerts.error_rate_threshold": intMeta("alerts", "Error-rate threshold", "Alert when this many api/provider/payments/job_dead errors occur within 15 minutes.", 1, 10_000, "errors / 15 min"),
  "alerts.monthly_spend_usd": intMeta("alerts", "Monthly spend budget", "Budget reference for third-party API spend. Informational until provider billing APIs are connected.", 0, 100_000, "USD"),
  "legal.updated": { group: "legal", label: "Legal documents last updated", help: "ISO date (YYYY-MM-DD), not in the future.", editor: "text", schema: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "not a real date").refine((v) => Date.parse(v) <= Date.now() + 86400_000, "cannot be in the future") },
};

export const isSettingKey = (k: string): k is SettingKey => Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, k);

/** Strict server-side validation: unknown keys, wrong types and out-of-range values are rejected. */
export function validateSetting(key: string, value: unknown): { key: SettingKey; value: unknown } {
  if (!isSettingKey(key)) throw new HttpError(404, "Unknown setting.", "not_found");
  const r = SETTING_META[key].schema.safeParse(value);
  if (!r.success) throw new HttpError(400, `${key}: ${r.error.issues.map((i) => i.message).join("; ")}`, "validation");
  return { key, value: r.data };
}

/** Values that behave like credentials (webhook URLs embed a token) are never shown or audited in full. */
export function maskSetting(key: string, value: unknown): unknown {
  if (key === "alerts.webhook_url" && typeof value === "string" && value) {
    try { const u = new URL(value); return `https://${u.hostname}/…${value.slice(-4)}`; } catch { return "[set]"; }
  }
  if (key === "alerts.email" && typeof value === "string" && value) return value.replace(/^(.).*(@.*)$/, "$1***$2");
  return value;
}

export async function updateSetting(keyRaw: string, valueRaw: unknown, actor: Actor, reason?: string): Promise<{ key: SettingKey; value: unknown; changed: boolean }> {
  const { key, value } = validateSetting(keyRaw, valueRaw);
  // Live payments can only be switched on with a stated reason and a configured payment provider, whichever screen is used.
  if (key === "flag.premium_checkout" && value === true) {
    if (!reason || reason.trim().length < 5) throw new HttpError(400, "A reason of at least 5 characters is required to enable live payments.", "reason_required");
    if (!process.env.NOWPAYMENTS_API_KEY || !process.env.NOWPAYMENTS_IPN_SECRET) throw new HttpError(409, "Checkout cannot be enabled until the NOWPayments API key and IPN secret are configured.", "provider_not_configured");
  }
  const before = (await getAllSettings())[key];
  if (JSON.stringify(before) === JSON.stringify(value)) return { key, value, changed: false };
  await db.setting.upsert({ where: { key }, create: { key, value: value as Prisma.InputJsonValue, updatedBy: actor.id }, update: { value: value as Prisma.InputJsonValue, updatedBy: actor.id } });
  invalidateSettings();
  await actor.log({ action: "setting.update", subjectType: "Setting", subjectId: key, before: { value: maskSetting(key, before) }, after: { value: maskSetting(key, value) }, reason });
  return { key, value, changed: true };
}

export async function resetSetting(keyRaw: string, actor: Actor, reason?: string): Promise<{ key: SettingKey; changed: boolean }> {
  if (!isSettingKey(keyRaw)) throw new HttpError(404, "Unknown setting.", "not_found");
  const row = await db.setting.findUnique({ where: { key: keyRaw } });
  if (!row) return { key: keyRaw, changed: false };
  await db.setting.delete({ where: { key: keyRaw } });
  invalidateSettings();
  await actor.log({ action: "setting.reset", subjectType: "Setting", subjectId: keyRaw, before: { value: maskSetting(keyRaw, row.value) }, after: { value: maskSetting(keyRaw, SETTING_DEFAULTS[keyRaw]), default: true }, reason });
  return { key: keyRaw, changed: true };
}

export async function settingsView() {
  const [values, rows] = await Promise.all([getAllSettings(), db.setting.findMany({ where: { key: { in: Object.keys(SETTING_DEFAULTS) } } })]);
  const stored = new Map(rows.map((r) => [r.key, r]));
  return (Object.keys(SETTING_DEFAULTS) as SettingKey[]).map((key) => {
    const m = SETTING_META[key];
    return { key, group: m.group, label: m.label, help: m.help, editor: m.editor, unit: m.unit, min: m.min, max: m.max, managedAt: m.managedAt, secretish: !!m.secretish, value: maskSetting(key, values[key]), isSet: m.secretish ? !!values[key] : undefined, default: SETTING_DEFAULTS[key] as unknown, overridden: stored.has(key), updatedAt: stored.get(key)?.updatedAt ?? null };
  });
}

// ——————————————————————————— Tool registry ———————————————————————————
export type ToolOverride = { disabled?: boolean; notice?: string; featuredOrder?: number };
const OverridePatch = z.object({ disabled: z.boolean().optional(), notice: z.string().trim().max(300).refine((v) => !/[<>]/.test(v), "plain text only").optional(), featuredOrder: z.union([z.number().int().min(1).max(999), z.null()]).optional() }).strict();

export async function setToolOverride(slug: string, patchRaw: unknown, actor: Actor, reason?: string): Promise<ToolOverride> {
  if (!getTool(slug)) throw new HttpError(404, "Unknown tool.", "not_found");
  const r = OverridePatch.safeParse(patchRaw);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  const all = { ...(await getSetting("tools.overrides")) } as Record<string, ToolOverride>;
  const before = all[slug] ?? {};
  const next: ToolOverride = { ...before };
  if (r.data.disabled !== undefined) { if (r.data.disabled) next.disabled = true; else delete next.disabled; }
  if (r.data.notice !== undefined) { if (r.data.notice) next.notice = r.data.notice; else delete next.notice; }
  if (r.data.featuredOrder !== undefined) { if (r.data.featuredOrder === null) delete next.featuredOrder; else next.featuredOrder = r.data.featuredOrder; }
  if (Object.keys(next).length) all[slug] = next; else delete all[slug];
  await db.setting.upsert({ where: { key: "tools.overrides" }, create: { key: "tools.overrides", value: all as Prisma.InputJsonValue, updatedBy: actor.id }, update: { value: all as Prisma.InputJsonValue, updatedBy: actor.id } });
  invalidateSettings();
  await actor.log({ action: "tool.override", subjectType: "Tool", subjectId: slug, before, after: next, reason });
  return next;
}

type CacheKind = "steam_profile" | "vanity" | "status" | "players";
export const TOOL_CACHES: Record<string, { kinds: CacheKind[]; label: string }> = {
  "report-cs2-player": { kinds: ["steam_profile", "vanity"], label: "Cached public Steam profiles and vanity lookups" },
  "steam-profile-checker": { kinds: ["steam_profile", "vanity"], label: "Cached public Steam profiles and vanity lookups" },
  "vac-ban-checker": { kinds: ["steam_profile"], label: "Cached public Steam profiles / ban summaries" },
  "steam-game-ban-checker": { kinds: ["steam_profile"], label: "Cached public Steam profiles / ban summaries" },
  "steamid-finder": { kinds: ["vanity", "steam_profile"], label: "Cached vanity lookups and profiles" },
  "steam-vanity-url-resolver": { kinds: ["vanity"], label: "Cached vanity URL lookups" },
  status: { kinds: ["status"], label: "CS2 server-status snapshots" },
  "cs2-player-count": { kinds: ["players"], label: "Latest player-count sample (history is kept)" },
};
/** Background job that refreshes a tool's data, where one exists. */
export const TOOL_REFRESH_JOB: Record<string, string> = { "cs2-player-count": "metrics.players", "cs2-ban-tracker": "watchlist.poll", "cs2-inventory-value": "prices.refresh", "cs2-inventory-lookup": "prices.refresh" };

/** Deletes cached provider data for one tool. The Steam caches are shared by the Steam tools (stated in the UI). */
export async function clearToolCache(slug: string, actor: Actor): Promise<Record<string, number>> {
  if (!getTool(slug)) throw new HttpError(404, "Unknown tool.", "not_found");
  const c = TOOL_CACHES[slug];
  if (!c) throw new HttpError(400, "This tool has no server-side cache.", "no_cache");
  const out: Record<string, number> = {};
  for (const k of c.kinds) {
    if (k === "steam_profile") out.steamProfiles = (await db.steamProfileCache.deleteMany({})).count;
    if (k === "vanity") out.vanity = (await db.vanityCache.deleteMany({})).count;
    if (k === "status") out.statusSnapshots = (await db.metricSnapshot.deleteMany({ where: { key: "cs2.status" } })).count;
    // Only the samples inside the 5-minute cache window: older samples are the history chart, not a cache.
    if (k === "players") out.playerSamples = (await db.metricSnapshot.deleteMany({ where: { key: "cs2.players", ts: { gte: new Date(Date.now() - 300_000) } } })).count;
  }
  await actor.log({ action: "tool.cache_clear", subjectType: "Tool", subjectId: slug, after: out });
  return out;
}

const minuteSlot = (now = Date.now()) => Math.floor(now / 60_000);

export async function refreshToolData(slug: string, actor: Actor): Promise<{ type: string; queued: boolean }> {
  if (!getTool(slug)) throw new HttpError(404, "Unknown tool.", "not_found");
  const type = TOOL_REFRESH_JOB[slug];
  if (!type) throw new HttpError(400, "This tool has no background refresh job; its data is fetched on demand.", "no_job");
  const job = await enqueue(type, {}, { idempotencyKey: `manual:${type}:${minuteSlot()}` });
  await actor.log({ action: "tool.refresh", subjectType: "Tool", subjectId: slug, after: { type, queued: !!job } });
  return { type, queued: !!job };
}

// ——————————————————————————— Jobs & workers ———————————————————————————
export const JOB_STATUSES = ["QUEUED", "RUNNING", "DONE", "DEAD", "DISCARDED"] as const;
export const SCHEDULE_MIN_SEC = 60;
export const SCHEDULE_MAX_SEC = 30 * 86400;

export async function setJobsPaused(paused: boolean, actor: Actor, reason?: string): Promise<boolean> {
  const before = await getSetting("flag.jobs_paused");
  if (before === paused) return paused;
  await db.setting.upsert({ where: { key: "flag.jobs_paused" }, create: { key: "flag.jobs_paused", value: paused, updatedBy: actor.id }, update: { value: paused, updatedBy: actor.id } });
  invalidateSettings();
  await actor.log({ action: paused ? "jobs.pause" : "jobs.resume", subjectType: "Setting", subjectId: "flag.jobs_paused", before: { value: before }, after: { value: paused }, reason });
  return paused;
}

const SchedulePatch = z.object({ enabled: z.boolean().optional(), intervalSec: z.number({ error: "interval must be a number" }).int("interval must be a whole number of seconds").min(SCHEDULE_MIN_SEC, `interval must be at least ${SCHEDULE_MIN_SEC} seconds`).max(SCHEDULE_MAX_SEC, "interval must be at most 30 days").optional() }).strict();

export async function updateSchedule(type: string, patchRaw: unknown, actor: Actor): Promise<JobSchedule> {
  const s = await db.jobSchedule.findUnique({ where: { type } });
  if (!s) throw new HttpError(404, "Schedule not found.", "not_found");
  const r = SchedulePatch.safeParse(patchRaw);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => i.message).join("; "), "validation");
  if (r.data.enabled === undefined && r.data.intervalSec === undefined) throw new HttpError(400, "Nothing to change.", "validation");
  const intervalSec = r.data.intervalSec ?? s.intervalSec;
  const enabled = r.data.enabled ?? s.enabled;
  const now = Date.now();
  const next = new Date(Math.max(now, (s.lastRunAt?.getTime() ?? now - intervalSec * 1000) + intervalSec * 1000));
  const after = await db.jobSchedule.update({ where: { type }, data: { intervalSec, enabled, nextRunAt: next } });
  await actor.log({ action: "schedule.update", subjectType: "JobSchedule", subjectId: type, before: { enabled: s.enabled, intervalSec: s.intervalSec }, after: { enabled, intervalSec } });
  return after;
}

/** "Run now": at most one manual run per schedule per minute (idempotency key), independent of the regular slot. */
export async function runScheduleNow(type: string, actor: Actor): Promise<{ queued: boolean; jobId: string | null }> {
  const s = await db.jobSchedule.findUnique({ where: { type } });
  if (!s) throw new HttpError(404, "Schedule not found.", "not_found");
  const job = await enqueue(type, {}, { idempotencyKey: `manual:${type}:${minuteSlot()}` });
  await actor.log({ action: "schedule.run_now", subjectType: "JobSchedule", subjectId: type, after: { queued: !!job, jobId: job?.id ?? null } });
  return { queued: !!job, jobId: job?.id ?? null };
}

/** Dead-letter retry: back to QUEUED with a clean attempt counter. Safe to repeat because handlers are idempotent. */
export async function retryJob(id: string, actor: Actor): Promise<Job> {
  const j = await db.job.findUnique({ where: { id } });
  if (!j) throw new HttpError(404, "Job not found.", "not_found");
  if (j.status !== "DEAD" && j.status !== "DISCARDED") throw new HttpError(409, `Only dead-letter or discarded jobs can be retried (this job is ${j.status}).`, "bad_state");
  const after = await db.job.update({ where: { id }, data: { status: "QUEUED", attempts: 0, runAt: new Date(), lockedAt: null, lockedBy: null, finishedAt: null } });
  await actor.log({ action: "job.retry", subjectType: "Job", subjectId: id, before: { status: j.status, attempts: j.attempts }, after: { status: "QUEUED", attempts: 0 } });
  return after;
}

export async function discardJob(id: string, actor: Actor, reason?: string): Promise<Job> {
  const j = await db.job.findUnique({ where: { id } });
  if (!j) throw new HttpError(404, "Job not found.", "not_found");
  if (j.status !== "DEAD") throw new HttpError(409, `Only dead-letter jobs can be discarded (this job is ${j.status}).`, "bad_state");
  const after = await db.job.update({ where: { id }, data: { status: "DISCARDED", finishedAt: new Date() } });
  await actor.log({ action: "job.discard", subjectType: "Job", subjectId: id, before: { status: j.status }, after: { status: "DISCARDED" }, reason });
  return after;
}

const SECRET_KEY = /key|token|secret|password|passwd|authorization|cookie|signature|credential/i;
const SECRET_VALUE: [RegExp, string][] = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [redacted]"],
  [/\b((?:api[_-]?)?key|token|secret|password|sig(?:nature)?)=([^&\s"']+)/gi, "$1=[redacted]"],
  [/\b(sk|pk|rk|re|xox[abp])[-_][A-Za-z0-9_-]{12,}/g, "[redacted]"],
  [/\b[A-Fa-f0-9]{32,}\b/g, "[redacted]"],
  [/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, "[redacted]"],
  [/[^\s@"']+@[^\s@"']+\.[a-z]{2,}/gi, "[redacted-email]"],
];

/** Redacts anything that looks like a key or token (by field name or by shape) before job/log data is displayed. */
export function redactSecrets(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return "[…]";
  if (typeof value === "string") return SECRET_VALUE.reduce((s, [re, rep]) => s.replace(re, rep), value);
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => redactSecrets(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SECRET_KEY.test(k) && v !== null && v !== undefined && v !== "" ? "[redacted]" : redactSecrets(v, depth + 1);
    return out;
  }
  return value;
}

export type Heartbeat = { at: Date; id: string; ageSec: number; stale: boolean } | null;
export const HEARTBEAT_STALE_SEC = 120;

export async function workerHeartbeat(now = Date.now()): Promise<Heartbeat> {
  const row = await db.setting.findUnique({ where: { key: "worker.heartbeat" } });
  const v = row?.value as { at?: string; id?: string } | undefined;
  if (!v?.at || Number.isNaN(Date.parse(v.at))) return null;
  const at = new Date(v.at);
  const ageSec = Math.max(0, Math.round((now - at.getTime()) / 1000));
  return { at, id: String(v.id ?? "unknown"), ageSec, stale: ageSec > HEARTBEAT_STALE_SEC };
}

export type OpsAlert = { level: "danger" | "warn"; text: string; href?: string };

export async function jobAlerts(): Promise<{ alerts: OpsAlert[]; heartbeat: Heartbeat; paused: boolean; dead: number; stuck: number; overdue: number }> {
  const now = Date.now();
  const [heartbeat, paused, dead, stuck, overdue] = await Promise.all([
    workerHeartbeat(now),
    getSetting("flag.jobs_paused"),
    db.job.count({ where: { status: "DEAD" } }),
    db.job.count({ where: { status: "RUNNING", lockedAt: { lt: new Date(now - 15 * 60_000) } } }),
    db.job.count({ where: { status: "QUEUED", runAt: { lt: new Date(now - 10 * 60_000) } } }),
  ]);
  const alerts: OpsAlert[] = [];
  if (!heartbeat) alerts.push({ level: "danger", text: "No worker heartbeat has ever been recorded. Start the worker (WORKER_INPROCESS=1 or npm run worker)." });
  else if (heartbeat.stale) alerts.push({ level: "danger", text: `Worker heartbeat is ${fmtAge(heartbeat.ageSec)} old — the worker appears to be down.` });
  if (paused) alerts.push({ level: "warn", text: "All background jobs are paused (flag.jobs_paused)." });
  if (dead) alerts.push({ level: "danger", text: `${dead} job${dead === 1 ? "" : "s"} in the dead-letter queue.`, href: "/admin/jobs?status=DEAD" });
  if (stuck) alerts.push({ level: "warn", text: `${stuck} job${stuck === 1 ? "" : "s"} running for more than 15 minutes (will be re-claimed automatically).`, href: "/admin/jobs?status=RUNNING" });
  if (overdue && !paused) alerts.push({ level: "warn", text: `${overdue} queued job${overdue === 1 ? "" : "s"} more than 10 minutes overdue.`, href: "/admin/jobs?status=QUEUED" });
  return { alerts, heartbeat, paused, dead, stuck, overdue };
}

export function fmtAge(sec: number): string {
  if (sec < 90) return `${sec}s`;
  if (sec < 5400) return `${Math.round(sec / 60)} min`;
  if (sec < 172800) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / 86400)} d`;
}

export function fmtInterval(sec: number): string {
  if (sec % 86400 === 0) return `${sec / 86400} d`;
  if (sec % 3600 === 0) return `${sec / 3600} h`;
  if (sec % 60 === 0) return `${sec / 60} min`;
  return `${sec} s`;
}

// ——————————————————————————— System ———————————————————————————
export async function dbPing(): Promise<{ ok: boolean; ms: number | null }> {
  const t = performance.now();
  try { await db.$queryRaw`SELECT 1`; return { ok: true, ms: Math.round((performance.now() - t) * 10) / 10 }; } catch { return { ok: false, ms: null }; }
}

export const MAIN_TABLES = ["User", "Session", "Case", "Order", "PaymentEvent", "Entitlement", "WatchlistItem", "Notification", "Ticket", "ContentItem", "ContentVersion", "SourceItem", "SocialDraft", "PageView", "Event", "ErrorLog", "Job", "AuditLog", "SteamProfileCache", "MetricSnapshot"] as const;

export async function dbStatus(): Promise<{ sizeBytes: number | null; tables: { name: string; rows: number | null }[]; lastMigration: { name: string; finishedAt: Date | null } | null; migrations: number | null }> {
  const size = await db.$queryRaw<{ n: bigint }[]>`SELECT pg_database_size(current_database()) AS n`.then((r) => Number(r[0].n)).catch(() => null);
  const tables = await Promise.all(MAIN_TABLES.map(async (name) => ({
    name,
    rows: await db.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT count(*)::int AS n FROM ${Prisma.raw(`"${name}"`)}`).then((r) => r[0].n).catch(() => null),
  })));
  const mig = await db.$queryRaw<{ migration_name: string; finished_at: Date | null; total: number }[]>`SELECT "migration_name", "finished_at", (SELECT count(*)::int FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL) AS total FROM "_prisma_migrations" ORDER BY "started_at" DESC LIMIT 1`.catch(() => []);
  return { sizeBytes: size, tables, lastMigration: mig[0] ? { name: mig[0].migration_name, finishedAt: mig[0].finished_at } : null, migrations: mig[0]?.total ?? null };
}

export function fmtBytes(n: number): string {
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
}

export function lastDays(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => new Date(now.getTime() - i * 86400_000).toISOString().slice(0, 10));
}

/** Provider usage per day (calls / errors) for the last `days` UTC days, newest first. */
export async function apiUsage(days = 14) {
  const d = lastDays(days);
  const rows = await db.apiUsage.findMany({ where: { day: { in: d } }, orderBy: [{ day: "desc" }, { provider: "asc" }] });
  const providers = [...new Set(rows.map((r) => r.provider))].sort();
  const totals = providers.map((p) => { const rs = rows.filter((r) => r.provider === p); return { provider: p, calls: rs.reduce((a, r) => a + r.calls, 0), errors: rs.reduce((a, r) => a + r.errors, 0) }; });
  return { days: d, rows, providers, totals };
}

/** Rotation instructions per secret: text only, never values. */
export const SECRET_ROTATION: Record<string, string> = {
  STEAM_API_KEY: "Steam → steamcommunity.com/dev/apikey → revoke and register a new key for the production domain → update the env var on the host → redeploy.",
  OWNER_STEAM_ID: "Not a secret. Change only to transfer ownership bootstrap; then redeploy.",
  NOWPAYMENTS_API_KEY: "NOWPayments dashboard → Settings → API keys → create a new key, delete the old one → update the env var → redeploy → place a sandbox test order.",
  NOWPAYMENTS_IPN_SECRET: "NOWPayments dashboard → Payment settings → generate a new IPN secret → update the env var → redeploy immediately (webhooks signed with the old secret are rejected).",
  ANTHROPIC_API_KEY: "Anthropic Console → API keys → create a new key, disable the old one → update the env var → redeploy.",
  OPENAI_API_KEY: "OpenAI dashboard → API keys → create a new key, revoke the old one → update the env var → redeploy.",
  RESEND_API_KEY: "Resend dashboard → API Keys → create a sending-only key, delete the old one → update the env var → redeploy → send a test notification.",
  FACEIT_API_KEY: "FACEIT developer portal → app → API keys → regenerate → update the env var → redeploy.",
  DISCORD_BOT_TOKEN: "Discord Developer Portal → application → Bot → Reset Token → update the env var → redeploy.",
  DISCORD_PUBLIC_KEY: "Not a secret (interaction verification key). Changes only if the Discord application is recreated.",
  TELEGRAM_BOT_TOKEN: "Telegram @BotFather → /revoke → pick the bot → update the env var with the new token → redeploy.",
  GOOGLE_SITE_VERIFICATION: "Not a secret. Search Console → Settings → Ownership verification → HTML tag value.",
  BING_SITE_VERIFICATION: "Not a secret. Bing Webmaster Tools → Settings → Verify ownership → meta tag value.",
  INDEXNOW_KEY: "Generate a new random key (8–128 hex characters), update the env var and redeploy so /<key>.txt serves it.",
  STEAMWEBAPI_KEY: "steamwebapi.com dashboard → API key → regenerate → update the env var → redeploy.",
  PANDASCORE_API_TOKEN: "PandaScore dashboard → API access → regenerate the token → update the env var → redeploy.",
  GSC_SERVICE_ACCOUNT_JSON: "Google Cloud console → IAM → Service accounts → Keys → add a new JSON key, delete the old one → update the env var (raw JSON or base64) or the secret file → redeploy. The account needs read access on the Search Console property.",
  GSC_SITE_URL: "Not a secret. The URL-prefix property exactly as registered in Search Console, e.g. https://cs2police.com/.",
  GSC_PROPERTY: "Not a secret. Optional explicit property id (e.g. sc-domain:cs2police.com); overrides GSC_SITE_URL for API calls.",
  DISCORD_APP_ID: "Not a secret. Discord Developer Portal → application → General Information → Application ID.",
  CLARITY_ID: "Not a secret. Microsoft Clarity → project → Settings → Overview → Project ID.",
  GTM_ID: "Not a secret. Google Tag Manager → container id (GTM-XXXX).",
  DATABASE_URL: "Hosting provider → database → rotate credentials → update DATABASE_URL on the web service and the worker → redeploy both.",
};

export const RESTORE_RUNBOOK = `Backups — managed by the hosting provider
The PostgreSQL database is a managed instance: the hosting provider takes the backups and keeps point-in-time recovery
according to the database plan. This application does not take, schedule or verify backups itself, so no backup
timestamps are shown here. Check the provider dashboard for the actual backup status.

Restore runbook (see DEPLOYMENT.md / OPERATIONS.md for the full text)
1. Declare the incident. Turn on maintenance mode and pause background jobs (Settings → flags).
2. In the hosting provider dashboard open the database → Recovery / Backups and pick the recovery point
   (the last moment before the incident).
3. Restore into a NEW database instance. Never overwrite the live instance.
4. Run "npx prisma migrate status" against the restored instance and confirm the migration list matches this page.
5. Point DATABASE_URL of the web service (and the worker, if it runs standalone) at the restored instance and redeploy.
6. Verify: System health is green, sign-in works, the latest orders and payment webhooks reconcile (Finance → Webhooks),
   and the audit log is intact (it is append-only).
7. Resume background jobs, turn maintenance mode off, and record the incident and the data-loss window.
8. Delete the damaged instance only after the retention period you are comfortable with.`;
