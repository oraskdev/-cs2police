import { Prisma } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { channelFor } from "../analytics";
import { ALL_TOOLS } from "@/tools/registry";

/**
 * First-party, cookieless analytics for the admin control center.
 *
 * Definitions (shown in the UI as well):
 * - Bots (`isBot`) and staff (`isStaff`) page views are excluded unless explicitly included.
 * - Unique visitors: `visitorHash` rotates every UTC day, so uniques are per-day and summed over the range.
 * - Sessions: an approximation — a visitor's views separated by a gap of more than 30 minutes start a new session.
 * - Real-time visitors: distinct visitor hashes with a page view in the last 5 minutes.
 * - Events carry no bot/staff flag: bots are dropped at ingestion, and staff are excluded by matching the
 *   visitor hash against staff page views in the same window.
 */

export const REALTIME_WINDOW_MIN = 5;
export const SESSION_GAP_MIN = 30;

export const TIMEZONES = [
  "UTC", "Europe/London", "Europe/Berlin", "Europe/Helsinki", "Europe/Kyiv", "Europe/Istanbul", "Europe/Moscow",
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney",
] as const;

export const PRESETS: { key: string; label: string; days: number }[] = [
  { key: "today", label: "Today", days: 1 },
  { key: "7d", label: "7 days", days: 7 },
  { key: "28d", label: "28 days", days: 28 },
  { key: "90d", label: "90 days", days: 90 },
];

export type Win = { start: Date; end: Date };
export type Opts = { tz: string; includeBots: boolean; includeStaff: boolean };
export type Range = Opts & {
  preset: string;
  /** Inclusive local dates (YYYY-MM-DD) in `tz`. */
  from: string;
  to: string;
  days: number;
  compare: boolean;
  cur: Win;
  prev: Win;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function tzOffsetMs(at: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - Math.floor(at / 1000) * 1000;
}

/** UTC instant of local midnight for a calendar date in a time zone. */
export function zonedMidnightUtc(date: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - tzOffsetMs(guess, tz);
  t = guess - tzOffsetMs(t, tz);
  return new Date(t);
}

export function localDate(at: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

type SP = URLSearchParams | Record<string, string | string[] | undefined>;
const getter = (sp: SP) => (k: string) => (sp instanceof URLSearchParams ? sp.get(k) ?? undefined : typeof sp[k] === "string" ? (sp[k] as string) : undefined);

/** Parses range/timezone/filter state from URL params. Everything has a safe default; invalid input falls back. */
export function parseRange(sp: SP, now = new Date()): Range {
  const get = getter(sp);
  const tz = (TIMEZONES as readonly string[]).includes(get("tz") ?? "") ? (get("tz") as string) : "UTC";
  const today = localDate(now, tz);
  let preset = get("range") ?? "28d";
  let from = get("from");
  let to = get("to");
  if (from && to && DATE_RE.test(from) && DATE_RE.test(to) && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to)) && from <= to && (!get("range") || get("range") === "custom")) {
    preset = "custom";
    if (to > today) to = today;
    if (from > to) from = to;
    // Hard cap so a typo cannot scan the whole table.
    if (addDays(from, 400) < to) from = addDays(to, -400);
  } else {
    const p = PRESETS.find((x) => x.key === preset) ?? PRESETS[2];
    preset = p.key;
    to = today;
    from = addDays(today, -(p.days - 1));
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400_000) + 1;
  const cur = { start: zonedMidnightUtc(from, tz), end: zonedMidnightUtc(addDays(to, 1), tz) };
  const prev = { start: zonedMidnightUtc(addDays(from, -days), tz), end: cur.start };
  return { preset, from, to, tz, days, compare: get("compare") !== "0", includeBots: get("bots") === "1", includeStaff: get("staff") === "1", cur, prev };
}

/** Serialises the range back to URL params (only non-default values) so links keep the current view. */
export function rangeParams(r: Range): Record<string, string | undefined> {
  return {
    ...(r.preset === "custom" ? { from: r.from, to: r.to } : { range: r.preset === "28d" ? undefined : r.preset }),
    tz: r.tz === "UTC" ? undefined : r.tz,
    bots: r.includeBots ? "1" : undefined,
    staff: r.includeStaff ? "1" : undefined,
    compare: r.compare ? undefined : "0",
  };
}

export function rangeQuery(r: Range, extra: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...rangeParams(r), ...extra })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}

// ——— SQL fragments ———
const T = (d: Date) => Prisma.sql`${d.toISOString().slice(0, 23).replace("T", " ")}::timestamp`;
const inWin = (w: Win, col = "ts") => Prisma.sql`${Prisma.raw(`"${col}"`)} >= ${T(w.start)} AND ${Prisma.raw(`"${col}"`)} < ${T(w.end)}`;
const pvFilter = (o: Opts) => Prisma.sql`${o.includeBots ? Prisma.empty : Prisma.sql`AND "isBot" = false`} ${o.includeStaff ? Prisma.empty : Prisma.sql`AND "isStaff" = false`}`;
const pvWhere = (w: Win, o: Opts) => Prisma.sql`${inWin(w)} ${pvFilter(o)}`;
const dayOf = (o: Opts, col = "ts") => Prisma.sql`to_char((${Prisma.raw(`"${col}"`)} AT TIME ZONE 'UTC') AT TIME ZONE ${o.tz}, 'YYYY-MM-DD')`;
/** Events have no staff flag; exclude visitor hashes that produced staff page views in the same window. */
const evWhere = (w: Win, o: Opts) => Prisma.sql`${inWin(w)} ${o.includeStaff ? Prisma.empty : Prisma.sql`AND ("visitorHash" IS NULL OR "visitorHash" NOT IN (SELECT DISTINCT "visitorHash" FROM "PageView" WHERE ${inWin(w)} AND "isStaff" = true))`}`;

// ——— Core metrics ———
export async function realtimeVisitors(o: Pick<Opts, "includeBots" | "includeStaff"> = { includeBots: false, includeStaff: false }, now = new Date()): Promise<number> {
  const w = { start: new Date(now.getTime() - REALTIME_WINDOW_MIN * 60_000), end: new Date(now.getTime() + 1000) };
  const rows = await db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "visitorHash")::int AS n FROM "PageView" WHERE ${pvWhere(w, { tz: "UTC", ...o })}`;
  return rows[0]?.n ?? 0;
}

export type Summary = { pageviews: number; visitors: number; sessions: number };

export async function summary(w: Win, o: Opts): Promise<Summary> {
  const [a, s] = await Promise.all([
    db.$queryRaw<{ pageviews: number; visitors: number }[]>`SELECT count(*)::int AS pageviews, count(DISTINCT "visitorHash")::int AS visitors FROM "PageView" WHERE ${pvWhere(w, o)}`,
    db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM (
        SELECT "ts", lag("ts") OVER (PARTITION BY "visitorHash" ORDER BY "ts") AS prev FROM "PageView" WHERE ${pvWhere(w, o)}
      ) s WHERE prev IS NULL OR "ts" - prev > ${Prisma.raw(`interval '${SESSION_GAP_MIN} minutes'`)}`,
  ]);
  return { pageviews: a[0]?.pageviews ?? 0, visitors: a[0]?.visitors ?? 0, sessions: s[0]?.n ?? 0 };
}

export type DayPoint = { day: string; pageviews: number; visitors: number };

function fillDays(from: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(from, i));
}

export async function dailySeries(w: Win, o: Opts, from: string, days: number): Promise<DayPoint[]> {
  const rows = await db.$queryRaw<DayPoint[]>`
    SELECT ${dayOf(o)} AS day, count(*)::int AS pageviews, count(DISTINCT "visitorHash")::int AS visitors
    FROM "PageView" WHERE ${pvWhere(w, o)} GROUP BY 1 ORDER BY 1`;
  const m = new Map(rows.map((r) => [r.day, r]));
  return fillDays(from, days).map((day) => m.get(day) ?? { day, pageviews: 0, visitors: 0 });
}

export async function registrationsSeries(w: Win, o: Opts, from: string, days: number): Promise<{ day: string; n: number }[]> {
  const rows = await db.$queryRaw<{ day: string; n: number }[]>`
    SELECT ${dayOf(o, "createdAt")} AS day, count(*)::int AS n FROM "User" WHERE ${inWin(w, "createdAt")} GROUP BY 1 ORDER BY 1`;
  const m = new Map(rows.map((r) => [r.day, r.n]));
  return fillDays(from, days).map((day) => ({ day, n: m.get(day) ?? 0 }));
}

// ——— Funnels ———
export type FunnelStep = { label: string; count: number; note?: string };
export type FunnelRow = FunnelStep & { fromPrev: number | null; fromFirst: number | null; dropPrev: number | null };

/** Step-to-step and overall conversion. A rate is `null` (unavailable) when its denominator is zero — never 0%. */
export function funnel(steps: FunnelStep[]): FunnelRow[] {
  return steps.map((s, i) => {
    const prev = i === 0 ? null : steps[i - 1].count;
    const first = steps[0].count;
    return {
      ...s,
      fromPrev: i === 0 ? null : prev ? s.count / prev : null,
      fromFirst: i === 0 ? null : first ? s.count / first : null,
      dropPrev: i === 0 || prev === null ? null : Math.max(0, prev - s.count),
    };
  });
}

/** Relative change vs. the comparison period; `null` when the previous value is zero (no meaningful percentage). */
export function pctChange(cur: number, prev: number): number | null {
  return prev === 0 ? null : (cur - prev) / prev;
}

export const fmtPct = (v: number | null, digits = 1) => (v === null ? "—" : `${(v * 100).toFixed(digits)}%`);
export const fmtDelta = (v: number | null) => (v === null ? "no comparison data" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}% vs previous period`);

async function eventVisitors(name: string, w: Win, o: Opts): Promise<number> {
  const r = await db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT coalesce("visitorHash", "id"::text))::int AS n FROM "Event" WHERE "name" = ${name} AND ${evWhere(w, o)}`;
  return r[0]?.n ?? 0;
}

export async function previousDemoReviews(w:Win, o:Opts) {
  return eventVisitors("demo_review_open",w,o);
}

export async function demoFunnel(w:Win,o:Opts) {
  const [landing,uploads,reviews,drafts,helper] = await Promise.all([
    db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "visitorHash")::int AS n FROM "PageView" WHERE "path" = '/cs2-cheat-checker' AND ${pvWhere(w,o)}`,
    ...["demo_upload_accepted","demo_review_open","demo_report_review","report_extension_open"].map(name=>eventVisitors(name,w,o)),
  ] as const);
  return funnel([
    {label:"Demo checker landing page",count:landing[0]?.n ?? 0},
    {label:"Upload accepted",count:uploads},
    {label:"Private analysis opened",count:reviews},
    {label:"Draft opened from demo",count:drafts},
    {label:"Chrome helper opened",count:helper,note:"all report sources"},
  ]);
}

export async function reportFunnel(w: Win, o: Opts): Promise<FunnelRow[]> {
  const [views, found, prepared, opened, saved, confirmed] = await Promise.all([
    db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "visitorHash")::int AS n FROM "PageView" WHERE "path" ~ '^(/[a-z]{2})?/report-now$' AND ${pvWhere(w, o)}`,
    eventVisitors("report_profile_found", w, o),
    eventVisitors("report_draft_ready", w, o),
    eventVisitors("report_steam_open", w, o),
    db.case.count({ where: { createdAt: { gte: w.start, lt: w.end } } }),
    db.order.count({ where: { product: "enhanced_report", confirmedAt: { gte: w.start, lt: w.end } } }),
  ]);
  return funnel([
    { label: "Report page", count: views[0]?.n ?? 0, note: "distinct visitors across languages" },
    { label: "Profile verified", count: found, note: "distinct visitors" },
    { label: "Draft ready", count: prepared, note: "distinct visitors" },
    { label: "Steam profile link opened", count: opened, note: "handoff clicks only" },
    { label: "New private cases", count: saved, note: "all cases created in period" },
    { label: "Enhanced Report payments", count: confirmed, note: "orders confirmed in period" },
  ]);
}

export async function checkoutFunnel(w: Win): Promise<FunnelRow[]> {
  const where = { createdAt: { gte: w.start, lt: w.end } };
  const [created, invoiced, confirmed] = await Promise.all([
    db.order.count({ where }),
    db.order.count({ where: { ...where, providerInvoiceId: { not: null } } }),
    db.order.count({ where: { ...where, OR: [{ status: "CONFIRMED" }, { confirmedAt: { not: null } }] } }),
  ]);
  return funnel([
    { label: "Orders created", count: created },
    { label: "Invoiced", count: invoiced, note: "a provider invoice was issued" },
    { label: "Confirmed", count: confirmed, note: "payment confirmed (includes later refunds)" },
  ]);
}

// ——— Tools ———
export type ToolUsage = { slug: string; name: string; status: string; views: number; visitors: number; completions: number; rate: number | null };

export async function toolUsage(w: Win, o: Opts): Promise<ToolUsage[]> {
  const paths = ALL_TOOLS.map((t) => `/${t.slug}`);
  const [pv, ev] = await Promise.all([
    db.$queryRaw<{ path: string; views: number; visitors: number }[]>`SELECT "path", count(*)::int AS views, count(DISTINCT "visitorHash")::int AS visitors FROM "PageView" WHERE "path" IN (${Prisma.join(paths)}) AND ${pvWhere(w, o)} GROUP BY 1`,
    db.$queryRaw<{ tool: string; n: number }[]>`SELECT "tool", count(*)::int AS n FROM "Event" WHERE "name" = 'tool_complete' AND "tool" IS NOT NULL AND ${evWhere(w, o)} GROUP BY 1`,
  ]);
  const pvm = new Map(pv.map((r) => [r.path, r]));
  const evm = new Map(ev.map((r) => [r.tool, r.n]));
  return ALL_TOOLS.map((t) => {
    const p = pvm.get(`/${t.slug}`);
    const completions = evm.get(t.slug) ?? 0;
    const views = p?.views ?? 0;
    return { slug: t.slug, name: t.name, status: t.status, views, visitors: p?.visitors ?? 0, completions, rate: views ? completions / views : null };
  }).sort((a, b) => b.completions - a.completions || b.views - a.views || a.slug.localeCompare(b.slug));
}

// ——— Breakdowns / drilldowns ———
export const DIMENSIONS = {
  pages: { title: "Top pages", lead: "Page views and visitors by path." },
  referrers: { title: "Referrers", lead: "External referring hosts. Views with no referrer (direct, apps, most AI assistants) are grouped as “(none)”." },
  utm: { title: "UTM campaigns", lead: "Tagged traffic by utm_source / utm_medium / utm_campaign." },
  landing: { title: "Landing pages", lead: "First page a visitor hash viewed on each day." },
  devices: { title: "Devices", lead: "Device class from viewport width (falls back to the user agent)." },
  locales: { title: "Locales", lead: "Browser language reported with the page view." },
  countries: { title: "Countries", lead: "Coarse country from a trusted edge header only. Often unavailable — never derived from stored IPs." },
  tools: { title: "Tool usage", lead: "Page views of each tool page, tool_complete events and completion rate (completions ÷ page views)." },
  errors: { title: "Errors", lead: "Server-side error log grouped by kind and path." },
  "404s": { title: "404 paths", lead: "Not-found paths recorded in the error log (kind 404)." },
} as const;
export type Dimension = keyof typeof DIMENSIONS;
export const isDimension = (d: string): d is Dimension => Object.prototype.hasOwnProperty.call(DIMENSIONS, d);

export type Column = { key: string; label: string; numeric?: boolean; pct?: boolean };
export type Table = { columns: Column[]; rows: Record<string, string | number | null>[]; total: number; unavailable?: string };

const PV_COL: Partial<Record<Dimension, { col: string; label: string }>> = {
  pages: { col: "path", label: "Path" },
  referrers: { col: "referrerHost", label: "Referrer host" },
  devices: { col: "device", label: "Device" },
  locales: { col: "locale", label: "Locale" },
  countries: { col: "country", label: "Country" },
};
const VIEW_COLS: Column[] = [{ key: "views", label: "Page views", numeric: true }, { key: "visitors", label: "Visitors", numeric: true }];
const NONE = "(none)";

export async function breakdown(dim: Dimension, w: Win, o: Opts, page = 1, size = 25): Promise<Table> {
  const skip = (page - 1) * size;
  const pv = PV_COL[dim];
  if (pv) {
    const col = Prisma.raw(`"${pv.col}"`);
    const [rows, tot] = await Promise.all([
      db.$queryRaw<{ key: string | null; views: number; visitors: number }[]>`
        SELECT ${col} AS key, count(*)::int AS views, count(DISTINCT "visitorHash")::int AS visitors
        FROM "PageView" WHERE ${pvWhere(w, o)} GROUP BY 1 ORDER BY 2 DESC, 1 ASC NULLS LAST LIMIT ${size} OFFSET ${skip}`,
      db.$queryRaw<{ n: number; known: number }[]>`SELECT (count(DISTINCT ${col}) + (CASE WHEN count(*) FILTER (WHERE ${col} IS NULL) > 0 THEN 1 ELSE 0 END))::int AS n, count(${col})::int AS known FROM "PageView" WHERE ${pvWhere(w, o)}`,
    ]);
    const total = tot[0]?.n ?? 0;
    const table: Table = { columns: [{ key: "key", label: pv.label }, ...VIEW_COLS], rows: rows.map((r) => ({ ...r, key: r.key ?? NONE })), total };
    // "Zero" and "unavailable" are different: if there is traffic but no row carries the attribute, say so.
    if (dim === "countries" && total > 0 && (tot[0]?.known ?? 0) === 0) return { ...table, rows: [], total: 0, unavailable: "Unavailable — no page view in this period carried a trusted country header." };
    return table;
  }
  if (dim === "utm") {
    const cond = Prisma.sql`("utmSource" IS NOT NULL OR "utmMedium" IS NOT NULL OR "utmCampaign" IS NOT NULL) AND ${pvWhere(w, o)}`;
    const [rows, tot] = await Promise.all([
      db.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; views: number; visitors: number }[]>`
        SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign, count(*)::int AS views, count(DISTINCT "visitorHash")::int AS visitors
        FROM "PageView" WHERE ${cond} GROUP BY 1, 2, 3 ORDER BY 4 DESC, 1, 2, 3 LIMIT ${size} OFFSET ${skip}`,
      db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "PageView" WHERE ${cond} GROUP BY "utmSource", "utmMedium", "utmCampaign") g`,
    ]);
    return { columns: [{ key: "source", label: "Source" }, { key: "medium", label: "Medium" }, { key: "campaign", label: "Campaign" }, ...VIEW_COLS], rows: rows.map((r) => ({ ...r, source: r.source ?? NONE, medium: r.medium ?? NONE, campaign: r.campaign ?? NONE })), total: tot[0]?.n ?? 0 };
  }
  if (dim === "landing") {
    const first = Prisma.sql`SELECT DISTINCT ON (x."visitorHash", x.d) x."path" FROM (SELECT "visitorHash", ${dayOf(o)} AS d, "path", "ts" FROM "PageView" WHERE ${pvWhere(w, o)}) x ORDER BY x."visitorHash", x.d, x."ts" ASC`;
    const [rows, tot] = await Promise.all([
      db.$queryRaw<{ key: string; entries: number }[]>`SELECT "path" AS key, count(*)::int AS entries FROM (${first}) f GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${size} OFFSET ${skip}`,
      db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "path")::int AS n FROM (${first}) f`,
    ]);
    return { columns: [{ key: "key", label: "Landing path" }, { key: "entries", label: "Entries (visitor-days)", numeric: true }], rows, total: tot[0]?.n ?? 0 };
  }
  if (dim === "tools") {
    const all = await toolUsage(w, o);
    return {
      columns: [{ key: "slug", label: "Tool" }, { key: "status", label: "Status" }, { key: "views", label: "Page views", numeric: true }, { key: "visitors", label: "Visitors", numeric: true }, { key: "completions", label: "Completions", numeric: true }, { key: "rate", label: "Completion rate", numeric: true, pct: true }],
      rows: all.slice(skip, skip + size).map((t) => ({ slug: t.slug, status: t.status, views: t.views, visitors: t.visitors, completions: t.completions, rate: t.rate })),
      total: all.length,
    };
  }
  // errors / 404s — ErrorLog
  const cond = dim === "404s" ? Prisma.sql`"kind" = '404' AND ${inWin(w)}` : Prisma.sql`${inWin(w)}`;
  if (dim === "404s") {
    const [rows, tot] = await Promise.all([
      db.$queryRaw<{ key: string | null; hits: number; last: Date }[]>`SELECT "path" AS key, count(*)::int AS hits, max("ts") AS last FROM "ErrorLog" WHERE ${cond} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${size} OFFSET ${skip}`,
      db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "ErrorLog" WHERE ${cond} GROUP BY "path") g`,
    ]);
    return { columns: [{ key: "key", label: "Path" }, { key: "hits", label: "Hits", numeric: true }, { key: "last", label: "Last seen (UTC)" }], rows: rows.map((r) => ({ key: r.key ?? NONE, hits: r.hits, last: r.last.toISOString().slice(0, 16).replace("T", " ") })), total: tot[0]?.n ?? 0 };
  }
  const [rows, tot] = await Promise.all([
    db.$queryRaw<{ kind: string; path: string | null; hits: number; last: Date }[]>`SELECT "kind", "path", count(*)::int AS hits, max("ts") AS last FROM "ErrorLog" WHERE ${cond} GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2 LIMIT ${size} OFFSET ${skip}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "ErrorLog" WHERE ${cond} GROUP BY "kind", "path") g`,
  ]);
  return { columns: [{ key: "kind", label: "Kind" }, { key: "path", label: "Path" }, { key: "hits", label: "Count", numeric: true }, { key: "last", label: "Last seen (UTC)" }], rows: rows.map((r) => ({ kind: r.kind, path: r.path ?? NONE, hits: r.hits, last: r.last.toISOString().slice(0, 16).replace("T", " ") })), total: tot[0]?.n ?? 0 };
}

export async function errorsByKind(w: Win): Promise<{ kind: string; n: number }[]> {
  return db.$queryRaw<{ kind: string; n: number }[]>`SELECT "kind", count(*)::int AS n FROM "ErrorLog" WHERE ${inWin(w)} GROUP BY 1 ORDER BY 2 DESC, 1`;
}

/**
 * Internal site searches: Event `site_search` (universal search: props.q, props.results, props.noResults) and the
 * older tools-directory filter Event `search` (props.q, props.results). Queries are stored lowercase, ≤ 60 chars.
 */
export async function topSearches(w: Win, o: Opts, onlyNoResults = false, limit = 15): Promise<{ q: string; n: number; noResults: number }[]> {
  const none = Prisma.sql`("props"->>'results' = '0' OR "props"->>'noResults' = 'true')`;
  return db.$queryRaw<{ q: string; n: number; noResults: number }[]>`
    SELECT lower("props"->>'q') AS q, count(*)::int AS n, (count(*) FILTER (WHERE ${none}))::int AS "noResults"
    FROM "Event" WHERE "name" IN ('search', 'site_search') AND "props"->>'q' IS NOT NULL AND ${evWhere(w, o)}
    GROUP BY 1 ${onlyNoResults ? Prisma.sql`HAVING count(*) FILTER (WHERE ${none}) > 0` : Prisma.empty} ORDER BY ${onlyNoResults ? Prisma.raw("3") : Prisma.raw("2")} DESC, 1 LIMIT ${limit}`;
}

// ——— SEO helpers ———
export async function aiReferrals(w: Win, o: Opts): Promise<{ key: string; views: number; visitors: number }[]> {
  return db.$queryRaw<{ key: string; views: number; visitors: number }[]>`
    SELECT "aiReferrer" AS key, count(*)::int AS views, count(DISTINCT "visitorHash")::int AS visitors FROM "PageView"
    WHERE "aiReferrer" IS NOT NULL AND ${pvWhere(w, o)} GROUP BY 1 ORDER BY 2 DESC, 1`;
}

/** Pages whose views fell versus the previous equal period (minimum volume so noise is not reported as decay). */
export async function decayingPages(r: Range, minPrev = 10, limit = 15): Promise<{ path: string; cur: number; prev: number; change: number }[]> {
  const rows = await db.$queryRaw<{ path: string; cur: number; prev: number }[]>`
    SELECT "path", (count(*) FILTER (WHERE "ts" >= ${T(r.cur.start)}))::int AS cur, (count(*) FILTER (WHERE "ts" < ${T(r.cur.start)}))::int AS prev
    FROM "PageView" WHERE "ts" >= ${T(r.prev.start)} AND "ts" < ${T(r.cur.end)} ${pvFilter(r)} AND "path" NOT LIKE '/admin%'
    GROUP BY 1 HAVING count(*) FILTER (WHERE "ts" < ${T(r.cur.start)}) >= ${minPrev}
       AND count(*) FILTER (WHERE "ts" >= ${T(r.cur.start)}) < count(*) FILTER (WHERE "ts" < ${T(r.cur.start)})
    ORDER BY (count(*) FILTER (WHERE "ts" < ${T(r.cur.start)}) - count(*) FILTER (WHERE "ts" >= ${T(r.cur.start)})) DESC LIMIT ${limit}`;
  return rows.map((x) => ({ ...x, change: (x.cur - x.prev) / x.prev }));
}

// ——— Growth ———
export type ChannelRow = { channel: string; visitors: number; share: number };

/** Channel of each visitor-day's first page view, classified with the same `channelFor` rules used at sign-up. */
export async function channels(w: Win, o: Opts): Promise<ChannelRow[]> {
  const rows = await db.$queryRaw<{ host: string | null; medium: string | null; source: string | null; n: number }[]>`
    SELECT "referrerHost" AS host, "utmMedium" AS medium, "utmSource" AS source, count(*)::int AS n FROM (
      SELECT DISTINCT ON ("visitorHash") "referrerHost", "utmMedium", "utmSource" FROM "PageView" WHERE ${pvWhere(w, o)} ORDER BY "visitorHash", "ts" ASC
    ) f GROUP BY 1, 2, 3`;
  const m = new Map<string, number>();
  for (const r of rows) { const c = channelFor(r.host, r.medium, r.source); m.set(c, (m.get(c) ?? 0) + r.n); }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m.entries()].map(([channel, visitors]) => ({ channel, visitors, share: total ? visitors / total : 0 })).sort((a, b) => b.visitors - a.visitors || a.channel.localeCompare(b.channel));
}

export type CampaignRow = { source: string; medium: string; campaign: string; visitors: number; signups: number; orders: number; signupRate: number | null; orderRate: number | null };

/** UTM campaign → visitors → sign-ups (User.utm*) → confirmed orders by those users, all within the window. */
export async function campaigns(w: Win, o: Opts, limit = 100): Promise<CampaignRow[]> {
  const [pv, users, orders] = await Promise.all([
    db.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; visitors: number }[]>`
      SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign, count(DISTINCT "visitorHash")::int AS visitors FROM "PageView"
      WHERE ("utmSource" IS NOT NULL OR "utmMedium" IS NOT NULL OR "utmCampaign" IS NOT NULL) AND ${pvWhere(w, o)} GROUP BY 1, 2, 3`,
    db.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; n: number }[]>`
      SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign, count(*)::int AS n FROM "User"
      WHERE ("utmSource" IS NOT NULL OR "utmMedium" IS NOT NULL OR "utmCampaign" IS NOT NULL) AND ${inWin(w, "createdAt")} GROUP BY 1, 2, 3`,
    db.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; n: number }[]>`
      SELECT u."utmSource" AS source, u."utmMedium" AS medium, u."utmCampaign" AS campaign, count(*)::int AS n FROM "Order" o JOIN "User" u ON u."id" = o."userId"
      WHERE (u."utmSource" IS NOT NULL OR u."utmMedium" IS NOT NULL OR u."utmCampaign" IS NOT NULL) AND o."confirmedAt" >= ${T(w.start)} AND o."confirmedAt" < ${T(w.end)} GROUP BY 1, 2, 3`,
  ]);
  const m = new Map<string, CampaignRow>();
  const row = (r: { source: string | null; medium: string | null; campaign: string | null }) => {
    const k = JSON.stringify([r.source, r.medium, r.campaign]);
    let x = m.get(k);
    if (!x) { x = { source: r.source ?? NONE, medium: r.medium ?? NONE, campaign: r.campaign ?? NONE, visitors: 0, signups: 0, orders: 0, signupRate: null, orderRate: null }; m.set(k, x); }
    return x;
  };
  for (const r of pv) row(r).visitors = r.visitors;
  for (const r of users) row(r).signups = r.n;
  for (const r of orders) row(r).orders = r.n;
  return [...m.values()].map((x) => ({ ...x, signupRate: x.visitors ? x.signups / x.visitors : null, orderRate: x.signups ? x.orders / x.signups : null })).sort((a, b) => b.visitors - a.visitors || b.signups - a.signups).slice(0, limit);
}

export async function signupsByChannel(w: Win): Promise<{ channel: string; n: number }[]> {
  const rows = await db.user.groupBy({ by: ["acquisitionChannel"], where: { createdAt: { gte: w.start, lt: w.end } }, _count: { _all: true } });
  return rows.map((r) => ({ channel: r.acquisitionChannel ?? "(unknown)", n: r._count._all })).sort((a, b) => b.n - a.n);
}

// ——— Own-origin probes (fixed paths on our own origin only; never a user-supplied URL) ———

export type Probe = { path: string; ok: boolean; status: number | null; error?: string; body?: string };

export async function probeOwn(path: string, withBody = false, timeoutMs = 4000): Promise<Probe> {
  if (!path.startsWith("/") || path.startsWith("//")) return { path, ok: false, status: null, error: "not an own-origin path" };
  try {
    const res = await fetch(`${env.origin}${path}`, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store", redirect: "manual", headers: { "User-Agent": "CS2Police-admin-selfcheck/1.0 (bot)" } });
    return { path, ok: res.status >= 200 && res.status < 300, status: res.status, body: withBody && res.ok ? (await res.text()).slice(0, 5_000_000) : undefined };
  } catch (e) {
    return { path, ok: false, status: null, error: e instanceof Error && e.name === "TimeoutError" ? "timed out" : "request failed" };
  }
}

export type SitemapRow = { path: string; status: number | null; ok: boolean; urls: number | null; error?: string };
export type SitemapInventory = { fetchedAt: string; index: SitemapRow; children: SitemapRow[]; totalUrls: number | null; skipped: number };

const countTag = (xml: string, tag: string) => (xml.match(new RegExp(`<${tag}[\\s>]`, "g")) ?? []).length;

/** Fetches our own /sitemap.xml and each child sitemap on our origin and counts the URLs they list. */
let pendingInventory: Promise<SitemapInventory> | undefined;

export function sitemapInventory(): Promise<SitemapInventory> {
  pendingInventory ??= fetchInventory().finally(() => { pendingInventory = undefined; });
  return pendingInventory;
}

async function fetchInventory(): Promise<SitemapInventory> {
  const root = await probeOwn("/sitemap.xml", true);
  const fetchedAt = new Date().toISOString();
  const xml = root.body ?? "";
  const isIndex = /<sitemapindex[\s>]/.test(xml);
  const index: SitemapRow = { path: root.path, status: root.status, ok: root.ok, urls: root.ok && !isIndex ? countTag(xml, "url") : null, error: root.error };
  if (!root.ok || !isIndex) return { fetchedAt, index, children: [], totalUrls: index.urls, skipped: 0 };
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  const paths: string[] = [];
  let skipped = 0;
  for (const l of locs) {
    try { const u = new URL(l); if (u.origin === env.origin || u.host === new URL(env.origin).host) paths.push(u.pathname + u.search); else skipped++; } catch { skipped++; }
  }
  const limited = paths.slice(0, 40);
  skipped += paths.length - limited.length;
  const children: SitemapRow[] = [];
  for (const path of limited) {
    const c = await probeOwn(path, true);
    children.push({ path, status: c.status, ok: c.ok, urls: c.ok ? countTag(c.body ?? "", "url") : null, error: c.error });
  }
  return { fetchedAt, index, children, totalUrls: children.every((c) => c.urls === null) ? null : children.reduce((a, c) => a + (c.urls ?? 0), 0), skipped };
}
