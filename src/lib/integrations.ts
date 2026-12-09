import { existsSync } from "node:fs";
import { db } from "./db";
import { env } from "./env";
import { getAllSettings, type SettingKey } from "./settings";
import { providerFetch, redactProviderText } from "./usage";
import { GSC_SECRET_FILE, GscError, gscProperty, listSites, loadServiceAccount } from "./gsc";

/**
 * Integration health registry for /admin/integrations. Everything returned from here is secret-free:
 * variables are reported as configured / missing / invalid only, and test results are built from fixed strings
 * plus HTTP status codes — never from response bodies, URLs or headers.
 */

/** A well-known public Steam account used for read-only connection tests (Valve co-founder, public profile). */
export const TEST_STEAM_ID = "76561197960287930";
const STEAM_API = "https://api.steampowered.com";
const LEETIFY_API = "https://api-public.cs-prod.leetify.com";

export type TestResult = { ok: boolean; status: number | null; ms: number; detail: string };
type VarDef = { name: string; required: boolean | (() => boolean); secret: boolean; state: () => VarState; note?: string };
export type VarState = "configured" | "missing" | "invalid";
type FlagKey = Extract<SettingKey, `flag.${string}`>;

export type IntegrationDef = {
  id: string;
  name: string;
  purpose: string;
  vars: VarDef[];
  /** Provider names as recorded by providerFetch (ApiUsage / ProviderStatus). */
  providers: string[];
  flag?: { key: FlagKey; note: string };
  rateLimit: string;
  freshness: string;
  /** One bounded, read-only request. Absent when no safe test exists (the reason is in testNote). */
  test?: () => Promise<TestResult>;
  testNote: string;
  /** Optional owner action link (e.g. a bot invite), computed from non-secret configuration. */
  action?: () => { label: string; href: string } | null;
};

const has = (v: string | undefined): VarState => (v ? "configured" : "missing");
const raw = (name: string): VarState => (process.env[name]?.trim() ? "configured" : "missing");
/** Set but rejected by the format check in env.ts. */
const formatted = (name: string, parsed: string | undefined): VarState => (parsed ? "configured" : raw(name) === "configured" ? "invalid" : "missing");

async function timed(fn: () => Promise<{ ok: boolean; status: number | null; detail: string }>): Promise<TestResult> {
  const t = performance.now();
  try {
    const r = await fn();
    return { ...r, ms: Math.round(performance.now() - t) };
  } catch (e) {
    const status = e instanceof GscError ? e.status : null;
    const detail = e instanceof GscError ? e.message : `Request failed: ${redactProviderText(String((e as Error)?.cause instanceof Error ? ((e as Error).cause as Error).message : (e as Error)?.message ?? e)).slice(0, 160)}`;
    return { ok: false, status, ms: Math.round(performance.now() - t), detail };
  }
}

/** Shared HTTP check: status → fixed human message. The response body is never read into the result. */
async function httpCheck(provider: string, url: string, init: RequestInit, okText: string, extra?: (status: number, res: Response) => Promise<{ ok: boolean; detail: string } | null>) {
  const res = await providerFetch(provider, url, init, { retries: 0, timeoutMs: 8000 });
  const special = extra ? await extra(res.status, res) : null;
  if (special) return { ...special, status: res.status };
  if (res.ok) return { ok: true, status: res.status, detail: okText };
  if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, detail: "The provider rejected the credentials (unauthorized or forbidden)." };
  return { ok: false, status: res.status, detail: `Unexpected answer from the provider (HTTP ${res.status}).` };
}

const missingKey = (name: string): TestResult => ({ ok: false, status: null, ms: 0, detail: `${name} is not configured, so no request was made.` });

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "steam",
    name: "Steam Web API",
    purpose: "Profiles, bans, friend lists, player counts and news.",
    vars: [{ name: "STEAM_API_KEY", required: true, secret: true, state: () => has(env.steamApiKey) }],
    providers: ["steam", "steam_friends"],
    rateLimit: "100,000 calls per day per key (Steam Web API Terms of Use).",
    freshness: "Profiles are cached for the retention.cache_minutes setting; ban status is read live.",
    testNote: `GET ISteamUser/GetPlayerSummaries for the fixed public account ${TEST_STEAM_ID}.`,
    test: () => (env.steamApiKey ? timed(() => httpCheck("steam", `${STEAM_API}/ISteamUser/GetPlayerSummaries/v2/?${new URLSearchParams({ key: env.steamApiKey ?? "", steamids: TEST_STEAM_ID })}`, {}, "Key accepted; a public profile summary was returned.")) : Promise.resolve(missingKey("STEAM_API_KEY"))),
  },
  {
    id: "steamwebapi",
    name: "SteamWebAPI (steamwebapi.com)",
    purpose: "Paid inventory source used instead of Steam's rate-limited inventory endpoint.",
    vars: [{ name: "STEAMWEBAPI_KEY", required: true, secret: true, state: () => has(env.steamWebApiComKey) }],
    providers: ["steamwebapi"],
    flag: { key: "flag.inventory_lookup", note: "Inventory tools kill switch (shared with the Steam inventory source)." },
    rateLimit: "Free plan: 5 requests per day. Paid plans are higher — check the steamwebapi.com dashboard.",
    freshness: "Inventories are fetched on demand; prices come from the separate price refresh job.",
    testNote: "Not offered: every request, including a test, counts against the daily quota (5/day on the free plan). Real traffic is shown instead.",
  },
  {
    id: "leetify",
    name: "Leetify public API",
    purpose: "Optional match statistics on player lookups. Works without a key at lower limits.",
    vars: [{ name: "LEETIFY_API_KEY", required: false, secret: true, state: () => has(env.leetifyApiKey), note: "Optional" }],
    providers: ["leetify"],
    flag: { key: "flag.leetify", note: "Off: Leetify is never contacted." },
    rateLimit: "Not published. Lower without a key; the key raises the limit.",
    freshness: "Read live per lookup.",
    testNote: `GET /v3/profile for the fixed public account ${TEST_STEAM_ID}. HTTP 404 (no Leetify profile) still proves the API answered.`,
    test: () => timed(() => httpCheck("leetify", `${LEETIFY_API}/v3/profile?steam64_id=${TEST_STEAM_ID}`, { headers: { Accept: "application/json", ...(env.leetifyApiKey ? { _leetify_key: env.leetifyApiKey } : {}) } }, "API reachable; a profile was returned.", async (s) => (s === 404 ? { ok: true, detail: "API reachable (no Leetify profile for the test account — that is a valid answer)." } : null))),
  },
  {
    id: "anthropic",
    name: "Anthropic API",
    purpose: "AI news drafts.",
    vars: [{ name: "ANTHROPIC_API_KEY", required: true, secret: true, state: () => has(env.anthropicApiKey) }],
    providers: ["anthropic"],
    flag: { key: "flag.ai_drafts", note: "Off: no AI draft job is queued." },
    rateLimit: "Per-organization requests and tokens per minute by usage tier (Anthropic Console → Limits).",
    freshness: "Not applicable (generation on demand).",
    testNote: "GET /v1/models?limit=1 — lists models only; no completion is requested and nothing is billed.",
    test: () => (env.anthropicApiKey ? timed(() => httpCheck("anthropic", "https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": env.anthropicApiKey ?? "", "anthropic-version": "2023-06-01" } }, "Key accepted; the models list was returned.")) : Promise.resolve(missingKey("ANTHROPIC_API_KEY"))),
  },
  {
    id: "openai",
    name: "OpenAI API",
    purpose: "Optional second AI provider.",
    vars: [{ name: "OPENAI_API_KEY", required: true, secret: true, state: () => has(env.openaiApiKey) }],
    providers: ["openai"],
    rateLimit: "Per-organization requests and tokens per minute by usage tier (OpenAI dashboard → Limits).",
    freshness: "Not applicable (generation on demand).",
    testNote: "GET /v1/models — lists models only; no completion is requested and nothing is billed.",
    test: () => (env.openaiApiKey ? timed(() => httpCheck("openai", "https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${env.openaiApiKey ?? ""}` } }, "Key accepted; the models list was returned.")) : Promise.resolve(missingKey("OPENAI_API_KEY"))),
  },
  {
    id: "pandascore",
    name: "PandaScore",
    purpose: "Esports matches and tournaments.",
    vars: [{ name: "PANDASCORE_API_TOKEN", required: true, secret: true, state: () => has(env.pandascoreApiToken) }],
    providers: ["pandascore"],
    rateLimit: "Free plan: 1,000 requests per hour (check the PandaScore dashboard for your plan).",
    freshness: "Depends on the caller's cache; PandaScore updates live matches within seconds.",
    testNote: "GET /csgo/matches/upcoming?per_page=1.",
    test: () => (env.pandascoreApiToken ? timed(() => httpCheck("pandascore", "https://api.pandascore.co/csgo/matches/upcoming?per_page=1", { headers: { Authorization: `Bearer ${env.pandascoreApiToken ?? ""}`, Accept: "application/json" } }, "Token accepted; one upcoming match was requested.")) : Promise.resolve(missingKey("PANDASCORE_API_TOKEN"))),
  },
  {
    id: "gsc",
    name: "Google Search Console",
    purpose: "Read-only search performance (clicks, impressions, CTR, position) on the SEO page.",
    vars: [
      { name: "GSC_SERVICE_ACCOUNT_JSON", required: true, secret: true, state: () => { const c = loadServiceAccount(); return c.account ? "configured" : c.source ? "invalid" : "missing"; }, note: `Or the secret file ${GSC_SECRET_FILE}` },
      { name: "GSC_SITE_URL", required: () => !env.gscProperty, secret: false, state: () => formatted("GSC_SITE_URL", env.gscSiteUrl), note: "Not needed when GSC_PROPERTY is set" },
      { name: "GSC_PROPERTY", required: false, secret: false, state: () => formatted("GSC_PROPERTY", env.gscProperty), note: "Optional, e.g. sc-domain:example.com" },
      { name: "Secret file", required: false, secret: true, state: () => (safeExists(GSC_SECRET_FILE) ? "configured" : "missing"), note: GSC_SECRET_FILE },
    ],
    providers: ["gsc"],
    flag: { key: "flag.gsc", note: "Off: the SEO page never calls the Search Console API." },
    rateLimit: "Search Analytics: 1,200 queries per minute per site and per user. This app makes at most 8 per SEO page view and caches results for 6 hours.",
    freshness: "Search Console data lags about 2–3 days; the most recent days are preliminary until Google finalizes them.",
    testNote: "Service-account token exchange, then GET sites.list (properties this account can read).",
    test: () => timed(async () => {
      const c = loadServiceAccount();
      if (!c.account) return { ok: false, status: null, detail: c.error ?? "No service account is configured, so no request was made." };
      const { status, sites } = await listSites(c.account);
      const prop = gscProperty();
      if (!prop) return { ok: false, status, detail: `Authenticated; ${sites.length} propert${sites.length === 1 ? "y is" : "ies are"} visible, but GSC_SITE_URL / GSC_PROPERTY is not set.` };
      const found = sites.some((s) => s.siteUrl === prop);
      return { ok: found, status, detail: found ? `Authenticated; the configured property is readable (${sites.length} visible in total).` : `Authenticated, but the configured property is not among the ${sites.length} visible to this service account. Add the account as a user of the property in Search Console.` };
    }),
  },
  {
    id: "resend",
    name: "Resend (email)",
    purpose: "Transactional notification emails and email alerts.",
    vars: [{ name: "RESEND_API_KEY", required: true, secret: true, state: () => has(env.resendApiKey) }],
    providers: ["resend"],
    flag: { key: "flag.email_notifications", note: "Off: notifications are dashboard-only." },
    rateLimit: "2 requests per second by default; the plan sets the daily/monthly email quota.",
    freshness: "Not applicable.",
    testNote: "GET /domains. A sending-only key is reported as valid but restricted (it cannot list domains).",
    test: () => (env.resendApiKey ? timed(() => httpCheck("resend", "https://api.resend.com/domains", { headers: { Authorization: `Bearer ${env.resendApiKey ?? ""}` } }, "Key accepted; the domain list was returned.", async (s, res) => {
      if (s !== 401) return null;
      const j = (await res.json().catch(() => null)) as { name?: unknown } | null;
      return j?.name === "restricted_api_key" ? { ok: true, detail: "Key is valid but restricted to sending (it cannot list domains). Sending should work." } : null;
    })) : Promise.resolve(missingKey("RESEND_API_KEY"))),
  },
  {
    id: "webpush",
    name: "Web Push (VAPID)",
    purpose: "Optional browser push notifications (briefing, training and match reminders, alerts). Hidden from users until all three values are set.",
    vars: [
      { name: "VAPID_PUBLIC_KEY", required: true, secret: false, state: () => formatted("VAPID_PUBLIC_KEY", env.vapidPublicKey) },
      { name: "VAPID_PRIVATE_KEY", required: true, secret: true, state: () => formatted("VAPID_PRIVATE_KEY", env.vapidPrivateKey) },
      { name: "VAPID_SUBJECT", required: true, secret: false, state: () => formatted("VAPID_SUBJECT", env.vapidSubject), note: "mailto: address or https URL the push services can contact." },
    ],
    providers: ["webpush"],
    rateLimit: "Set by each browser's push service; expired subscriptions (404/410) are removed automatically.",
    freshness: "Not applicable.",
    testNote: "Not offered: a push can only be sent to a real subscribed device. Use \"Send a test\" in Dashboard → Notifications.",
  },
  {
    id: "discord",
    name: "Discord bot",
    purpose: "Slash-command interactions and distribution.",
    vars: [
      { name: "DISCORD_APP_ID", required: true, secret: false, state: () => has(env.discordAppId) },
      { name: "DISCORD_BOT_TOKEN", required: true, secret: true, state: () => has(env.discordBotToken) },
      { name: "DISCORD_PUBLIC_KEY", required: true, secret: false, state: () => (env.discordPublicKey ? (/^[a-f0-9]{64}$/i.test(env.discordPublicKey) ? "configured" : "invalid") : "missing") },
    ],
    providers: ["discord"],
    flag: { key: "flag.discord", note: "Off: bot features are disabled." },
    rateLimit: "50 requests per second globally per bot, plus per-route buckets.",
    freshness: "Not applicable.",
    testNote: "GET /users/@me/guilds with the bot token: proves the token and reports how many servers the bot is in.",
    test: () =>
      env.discordBotToken
        ? timed(() =>
            httpCheck("discord", "https://discord.com/api/v10/users/@me/guilds?limit=200", { headers: { Authorization: `Bot ${env.discordBotToken ?? ""}` } }, "Bot token accepted.", async (status, res) => {
              if (status !== 200) return null;
              const list = (await res.json().catch(() => null)) as unknown;
              const n = Array.isArray(list) ? list.length : 0;
              return n > 0
                ? { ok: true, detail: `Bot token accepted; the bot is in ${n} server${n === 1 ? "" : "s"}.` }
                : { ok: false, detail: "Bot token accepted, but the bot is not in any server yet. Use the invite link to add it." };
            }),
          )
        : Promise.resolve(missingKey("DISCORD_BOT_TOKEN")),
    action: () =>
      env.discordAppId && /^\d{15,22}$/.test(env.discordAppId)
        ? { label: "Invite the bot to a server", href: `https://discord.com/oauth2/authorize?client_id=${env.discordAppId}&scope=bot%20applications.commands&permissions=2048` }
        : null,
  },
  {
    id: "telegram",
    name: "Telegram bot",
    purpose: "Bot webhook replies.",
    vars: [{ name: "TELEGRAM_BOT_TOKEN", required: true, secret: true, state: () => has(env.telegramBotToken) }],
    providers: ["telegram"],
    flag: { key: "flag.telegram", note: "Off: bot features are disabled." },
    rateLimit: "About 30 messages per second overall, 1 per second per chat, 20 per minute per group.",
    freshness: "Not applicable.",
    testNote: "GET getMe.",
    test: () => (env.telegramBotToken ? timed(() => httpCheck("telegram", `https://api.telegram.org/bot${env.telegramBotToken ?? ""}/getMe`, {}, "Bot token accepted.", async (s) => (s === 404 ? { ok: false, detail: "Telegram did not recognise the token (HTTP 404)." } : null))) : Promise.resolve(missingKey("TELEGRAM_BOT_TOKEN"))),
  },
  {
    id: "nowpayments",
    name: "NOWPayments",
    purpose: "Hosted crypto invoices for premium reports.",
    vars: [
      { name: "NOWPAYMENTS_API_KEY", required: true, secret: true, state: () => has(env.nowpaymentsApiKey) },
      { name: "NOWPAYMENTS_IPN_SECRET", required: true, secret: true, state: () => has(env.nowpaymentsIpnSecret) },
    ],
    providers: ["nowpayments"],
    flag: { key: "flag.premium_checkout", note: "Live payments switch (turning it on needs a reason; use Settings)." },
    rateLimit: "Not published.",
    freshness: "Payment state arrives by signed IPN webhook; see Finance → Webhooks.",
    testNote: "GET /v1/status (API availability only — it does not check the key or the IPN secret).",
    test: () => timed(() => httpCheck("nowpayments", `${env.nowpaymentsSandbox ? "https://api-sandbox.nowpayments.io/v1" : "https://api.nowpayments.io/v1"}/status`, {}, "API is up (status endpoint answered). The key itself is not checked by this endpoint.")),
  },
  {
    id: "clarity",
    name: "Microsoft Clarity",
    purpose: "Client-side session analytics (loaded only when configured).",
    vars: [{ name: "CLARITY_ID", required: true, secret: false, state: () => formatted("CLARITY_ID", env.clarityId) }],
    providers: [],
    rateLimit: "Not applicable (browser script).",
    freshness: "Clarity dashboards update within about 2 hours.",
    testNote: "Not offered: there is no server-side API; only the id format is checked.",
  },
  {
    id: "gtm",
    name: "Google Tag Manager",
    purpose: "Client-side tag container (loaded only when configured).",
    vars: [{ name: "GTM_ID", required: true, secret: false, state: () => formatted("GTM_ID", env.gtmId) }],
    providers: [],
    rateLimit: "Not applicable (browser script).",
    freshness: "Not applicable.",
    testNote: "Not offered: there is no server-side API; only the id format is checked.",
  },
  {
    id: "indexnow",
    name: "IndexNow",
    purpose: "Notifies participating search engines of changed URLs.",
    vars: [{ name: "INDEXNOW_KEY", required: true, secret: false, state: () => has(env.indexNowKey) }],
    providers: ["indexnow"],
    rateLimit: "Up to 10,000 URLs per submission.",
    freshness: "Submissions are sent by a background job after content changes.",
    testNote: "Not offered: the only API call submits URLs, which is not read-only. The key file is served at /<key>.txt.",
  },
  {
    id: "database",
    name: "PostgreSQL",
    purpose: "Primary database.",
    vars: [{ name: "DATABASE_URL", required: true, secret: true, state: () => (env.databaseConfigured ? "configured" : "missing") }],
    providers: [],
    rateLimit: "Connection limit depends on the database plan.",
    freshness: "Live.",
    testNote: "SELECT 1.",
    test: () => timed(async () => { await db.$queryRaw`SELECT 1`; return { ok: true, status: null, detail: "SELECT 1 answered." }; }),
  },
];

function safeExists(p: string): boolean {
  try { return existsSync(p); } catch { return false; }
}

export function getIntegration(id: string): IntegrationDef | undefined {
  return INTEGRATIONS.find((i) => i.id === id);
}

export type IntegrationStatus = "configured" | "partial" | "missing" | "optional" | "invalid";

export function integrationState(def: IntegrationDef): { status: IntegrationStatus; vars: { name: string; required: boolean; secret: boolean; state: VarState; note?: string }[] } {
  const vars = def.vars.map((v) => ({ name: v.name, required: typeof v.required === "function" ? v.required() : v.required, secret: v.secret, state: v.state(), note: v.note }));
  const req = vars.filter((v) => v.required);
  let status: IntegrationStatus;
  if (vars.some((v) => v.state === "invalid")) status = "invalid";
  else if (req.length === 0) status = vars.some((v) => v.state === "configured") ? "configured" : "optional";
  else if (req.every((v) => v.state === "configured")) status = "configured";
  else if (req.some((v) => v.state === "configured")) status = "partial";
  else status = "missing";
  return { status, vars };
}

const lastDays = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10));

/** Secret-free summary for the integrations panel: configuration, usage counters, last outcomes and flags. */
export async function integrationsSummary() {
  const days = lastDays(14);
  const providers = [...new Set(INTEGRATIONS.flatMap((i) => i.providers))];
  const [usage, statuses, settings, gscLatest] = await Promise.all([
    db.apiUsage.findMany({ where: { day: { in: days }, provider: { in: providers } } }).catch(() => []),
    db.providerStatus.findMany({ where: { provider: { in: providers } } }).catch(() => []),
    getAllSettings(),
    db.gscCache.findFirst({ orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } }).catch(() => null),
  ]);
  return INTEGRATIONS.map((def) => {
    const st = integrationState(def);
    const rows = usage.filter((u) => def.providers.includes(u.provider));
    const sum = (rs: typeof rows) => ({ calls: rs.reduce((a, r) => a + r.calls, 0), errors: rs.reduce((a, r) => a + r.errors, 0) });
    const ps = statuses.filter((s) => def.providers.includes(s.provider));
    const latest = <K extends "lastSuccessAt" | "lastFailureAt">(k: K) => ps.map((s) => s[k]).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const newest = ps.slice().sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    const failSrc = ps.filter((s) => s.lastFailureAt).sort((a, b) => b.lastFailureAt!.getTime() - a.lastFailureAt!.getTime())[0];
    return {
      id: def.id,
      name: def.name,
      purpose: def.purpose,
      status: st.status,
      vars: st.vars,
      providers: def.providers,
      usage: { today: sum(rows.filter((r) => r.day === days[0])), days14: sum(rows) },
      last: { successAt: latest("lastSuccessAt"), failureAt: latest("lastFailureAt"), status: newest?.lastStatus ?? null, error: failSrc?.lastError ? redactProviderText(failSrc.lastError) : null },
      flag: def.flag ? { key: def.flag.key, enabled: settings[def.flag.key] === true, note: def.flag.note } : null,
      rateLimit: def.rateLimit,
      freshness: def.id === "gsc" && gscLatest ? `${def.freshness} Newest cached response: ${gscLatest.fetchedAt.toISOString().slice(0, 16).replace("T", " ")} UTC.` : def.freshness,
      test: { available: !!def.test, note: def.testNote },
      action: def.action?.() ?? null,
    };
  });
}
export type IntegrationSummary = Awaited<ReturnType<typeof integrationsSummary>>[number];

/** Runs one integration's connection test. The result never contains secret material. */
export async function testIntegration(id: string): Promise<TestResult | null> {
  const def = getIntegration(id);
  if (!def?.test) return null;
  const r = await def.test();
  return { ...r, detail: redactProviderText(r.detail) };
}
