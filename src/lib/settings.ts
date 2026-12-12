import { db } from "./db";

/**
 * Owner-configurable settings and feature flags, stored in the Setting table.
 * Defaults live here; anything not overridden in the database uses the default.
 */
export const SETTING_DEFAULTS = {
  // Kill switches / feature flags
  "flag.reporting": true,
  "flag.premium_checkout": true,
  "flag.watchlist": true,
  "flag.email_notifications": false,
  "flag.news_auto_publish": false,
  "flag.ai_drafts": true,
  "flag.inventory_lookup": true, // kill switch for the inventory tools, price refresh and leaderboard
  "flag.inventory_discovery": true, // pause switch for the inventory.discover crawl only
  "flag.faceit": false,
  "flag.leetify": true, // kill switch for the optional Leetify match data on player lookups (public API, key optional)
  "flag.discord": true, // kill switch only: the endpoint also needs DISCORD_PUBLIC_KEY, which is the real opt-in
  "flag.telegram": true, // kill switch only: the webhook also needs TELEGRAM_BOT_TOKEN
  "flag.gsc": true, // kill switch only: the read-only Search Console API also needs a service account
  "flag.signups": true,
  "flag.maintenance": false,
  "flag.jobs_paused": false,
  "flag.analytics": true,
  "flag.coach": true, // AI coach: also needs ANTHROPIC_API_KEY or OPENAI_API_KEY
  // AI coach spending controls (US cents). Requests stop for everyone once a budget is reached.
  "coach.daily_budget_cents": 300,
  "coach.monthly_budget_cents": 3000,
  "coach.per_user_daily": 8,
  "coach.model_simple": "claude-haiku-5-5",
  "coach.model_complex": "claude-sonnet-5-5",
  "coach.model_fallback": "gpt-4o-mini",
  // Demo analysis (server-side CS2 demo parser). Uploads are the user's own demos; only derived stats are stored.
  "flag.demo_analysis": true,
  "demo.max_upload_mb": 300,
  "demo.daily_cap": 5,
  "demo.parse_timeout_sec": 120,
  "demo.max_memory_mb": 600,
  // Commerce
  "price.enhanced_report_cents": 299,
  "payments.currencies": ["btc", "eth", "ltc", "usdtbsc", "usdcbsc", "usdtmatic", "trx", "sol", "xrp", "ton", "doge"],
  "premium.monitoring_days": 90,
  // Anti-abuse
  "limit.cases_per_day": 10,
  "limit.cases_per_target_days": 7,
  "limit.lookups_per_minute": 20,
  "limit.watchlist_max": 10,
  "limit.watchlist_poll_minutes": 360,
  // Inventory leaderboard and discovery crawl (hard limits; the crawl must never hammer Steam)
  "inventory.min_value_cents": 5000,
  "prices.history_min_cents": 500,
  "inventory.crawl_max_depth": 3,
  "inventory.crawl_per_run": 40,
  "inventory.crawl_delay_ms": 3000,
  "inventory.crawl_daily_cap": 2000,
  "inventory.crawl_queue_cap": 200000,
  // Giveaway: people who joined through the owner's social channels, as reported by the owner. Shown separately
  // from verified on-site entries and never added to them. 0 hides it.
  "giveaway.social_joined": 0,
  // Retention (days)
  "retention.evidence_days": 90,
  "retention.pageviews_days": 400,
  "retention.cache_minutes": 15,
  "retention.archived_case_days": 365,
  // SEO autopilot: automatic title/description changes (off until the owner turns it on) and their weekly cap
  "seo.auto_apply": false,
  "seo.auto_apply_per_week": 3,
  // Locales enabled for indexing (English first; others only once validated)
  "locales.enabled": ["en"],
  // Brand / navigation
  "brand.tagline": "Play Fair. Fight Cheaters.",
  "brand.contact_email": "support@cs2police.com",
  "nav.announcement": "",
  "copy.report_disclaimer_title": "Before you report",
  "copy.report_disclaimer_body": "This tool is intended for reporting genuine rule violations only. Do not submit a report unless you believe the player broke the rules. Do not use it as a joke, and do not mass-report friends. False or abusive reports can result in bans.\n\nA paid mass report saves the case and watches the public Steam ban record for 90 days. We notify you if a ban appears. Only Valve issues the ban.",
  // Tool registry overrides: { [slug]: { disabled?: boolean, notice?: string, featuredOrder?: number } }
  "tools.overrides": {},
  // Alerts
  "alerts.webhook_url": "",
  "alerts.email": "",
  "alerts.error_rate_threshold": 25,
  "alerts.monthly_spend_usd": 80,
  // Legal doc versions
  "legal.updated": "2026-12-06",
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
type Widen<T> = T extends boolean ? boolean : T extends number ? number : T extends string ? string : T extends readonly string[] ? string[] : Record<string, { disabled?: boolean; notice?: string; featuredOrder?: number }>;
export type SettingValue<K extends SettingKey> = Widen<(typeof SETTING_DEFAULTS)[K]>;

let cache: { at: number; map: Map<string, unknown> } | null = null;
const TTL = 15_000;

async function load(): Promise<Map<string, unknown>> {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  try {
    const rows = await db.setting.findMany({ where: { key: { in: Object.keys(SETTING_DEFAULTS) } } });
    cache = { at: Date.now(), map: new Map(rows.map((r) => [r.key, r.value as unknown])) };
  } catch {
    // Database unavailable (e.g. during static build): fall back to defaults.
    cache = { at: Date.now(), map: new Map() };
  }
  return cache.map;
}

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const m = await load();
  return (m.has(key) ? m.get(key) : SETTING_DEFAULTS[key]) as SettingValue<K>;
}

export async function getAllSettings(): Promise<Record<string, unknown>> {
  const m = await load();
  const out: Record<string, unknown> = { ...SETTING_DEFAULTS };
  for (const [k, v] of m) if (k in SETTING_DEFAULTS) out[k] = v;
  return out;
}

export async function setSetting<K extends SettingKey>(key: K, value: SettingValue<K>, updatedBy?: string) {
  await db.setting.upsert({
    where: { key },
    create: { key, value: value as never, updatedBy },
    update: { value: value as never, updatedBy },
  });
  cache = null;
}

export function invalidateSettings() {
  cache = null;
}

export async function flag(name: Extract<SettingKey, `flag.${string}`>): Promise<boolean> {
  return (await getSetting(name)) as boolean;
}
