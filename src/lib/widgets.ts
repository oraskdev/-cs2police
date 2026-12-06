import { z } from "zod";
import type { User, Widget } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { ipHash, publicId } from "./crypto";
import { HttpError } from "./session";
import { rateLimit } from "./ratelimit";
import { getTool } from "@/tools/registry";
import { isEmbeddable } from "@/tools/embeddable";
import { WIDGET_ID_RE, WIDGET_MAX_PER_USER, WIDGET_OTHER_HOST, WIDGET_REF_HOSTS_PER_DAY, normalizeDomain, refHostOf } from "./widget-snippets";

export { WIDGET_MAX_PER_USER, WIDGET_REF_HOSTS_PER_DAY, WIDGET_OTHER_HOST };
/** Loads counted per visitor address (hashed) per widget per minute. Further loads still render, uncounted. */
export const WIDGET_LOADS_PER_IP_PER_MIN = 6;

const Name = z.string().trim().min(2, "Give the widget a name of at least 2 characters.").max(60, "Keep the name to 60 characters or fewer.");
export const WidgetCreateInput = z.object({ toolSlug: z.string().max(80), name: Name, siteDomain: z.string().max(200).optional().nullable() });
export const WidgetUpdateInput = z.object({ name: Name.optional(), siteDomain: z.string().max(200).optional().nullable() });

function embeddableTool(slug: string) {
  const t = getTool(slug);
  if (!t || t.status !== "live" || !isEmbeddable(slug)) throw new HttpError(400, "That tool cannot be embedded. Pick one from the list of embeddable tools.", "not_embeddable");
  return t;
}

function domainOrThrow(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined || raw.trim() === "") return null;
  const d = normalizeDomain(raw);
  if (!d) throw new HttpError(400, "Enter the domain as a plain hostname, for example example.com.", "bad_domain");
  return d;
}

const today = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
const daysAgo = (n: number) => new Date(today().getTime() - n * 86400_000);

/** Creates a widget for a signed-in, active account. At most WIDGET_MAX_PER_USER per account. */
export async function createWidget(user: Pick<User, "id" | "state">, input: z.input<typeof WidgetCreateInput>): Promise<Widget> {
  if (user.state !== "ACTIVE") throw new HttpError(403, "This account cannot create widgets.", "account_inactive");
  const p = WidgetCreateInput.safeParse(input);
  if (!p.success) throw new HttpError(400, p.error.issues[0]?.message ?? "Invalid widget.", "validation");
  const tool = embeddableTool(p.data.toolSlug);
  const siteDomain = domainOrThrow(p.data.siteDomain);
  const n = await db.widget.count({ where: { userId: user.id } });
  if (n >= WIDGET_MAX_PER_USER) throw new HttpError(409, `You can have up to ${WIDGET_MAX_PER_USER} widgets. Delete one you no longer use first.`, "limit");
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.widget.create({ data: { publicId: publicId("W"), userId: user.id, toolSlug: tool.slug, name: p.data.name, siteDomain } });
    } catch (e) {
      // A public-id collision is astronomically unlikely; retry a couple of times rather than fail the request.
      if (attempt >= 2 || (e as { code?: string }).code !== "P2002") throw e;
    }
  }
}

/** Owner-scoped load: someone else's widget (or an unknown id) is always a 404. */
async function ownWidget(userId: string, id: string): Promise<Widget> {
  const w = WIDGET_ID_RE.test(id) ? await db.widget.findFirst({ where: { publicId: id, userId } }) : null;
  if (!w) throw new HttpError(404, "Widget not found.", "not_found");
  return w;
}

export type WidgetStats = { total: number; hosts: { host: string; loads: number }[]; lastDay: string | null };
export type WidgetView = { publicId: string; toolSlug: string; toolName: string; name: string; siteDomain: string | null; createdAt: Date; disabledAt: Date | null; disabledReason: string | null; stats: WidgetStats };

async function statsFor(widgetIds: string[], days: number): Promise<Map<string, WidgetStats>> {
  const out = new Map<string, WidgetStats>();
  if (!widgetIds.length) return out;
  const rows = await db.widgetLoad.findMany({ where: { widgetId: { in: widgetIds }, day: { gte: daysAgo(days - 1) } }, orderBy: { day: "asc" } });
  for (const r of rows) {
    const s = out.get(r.widgetId) ?? { total: 0, hosts: [], lastDay: null };
    s.total += r.loads;
    const h = s.hosts.find((x) => x.host === r.refHost);
    if (h) h.loads += r.loads; else s.hosts.push({ host: r.refHost, loads: r.loads });
    s.lastDay = r.day.toISOString().slice(0, 10);
    out.set(r.widgetId, s);
  }
  for (const s of out.values()) s.hosts.sort((a, b) => b.loads - a.loads || a.host.localeCompare(b.host));
  return out;
}

function view(w: Widget, stats?: WidgetStats): WidgetView {
  return { publicId: w.publicId, toolSlug: w.toolSlug, toolName: getTool(w.toolSlug)?.name ?? w.toolSlug, name: w.name, siteDomain: w.siteDomain, createdAt: w.createdAt, disabledAt: w.disabledAt, disabledReason: w.disabledReason, stats: stats ?? { total: 0, hosts: [], lastDay: null } };
}

/** The account's widgets, newest first, with real load counts for the last `days` days (UTC). */
export async function listWidgets(userId: string, days = 30): Promise<WidgetView[]> {
  const ws = await db.widget.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: WIDGET_MAX_PER_USER });
  const stats = await statsFor(ws.map((w) => w.id), days);
  return ws.map((w) => view(w, stats.get(w.id)));
}

export async function getWidget(userId: string, id: string, days = 30): Promise<WidgetView> {
  const w = await ownWidget(userId, id);
  return view(w, (await statsFor([w.id], days)).get(w.id));
}

export async function updateWidget(userId: string, id: string, input: z.input<typeof WidgetUpdateInput>): Promise<WidgetView> {
  const w = await ownWidget(userId, id);
  const p = WidgetUpdateInput.safeParse(input);
  if (!p.success) throw new HttpError(400, p.error.issues[0]?.message ?? "Invalid widget.", "validation");
  const data: { name?: string; siteDomain?: string | null } = {};
  if (p.data.name !== undefined) data.name = p.data.name;
  if (p.data.siteDomain !== undefined) data.siteDomain = domainOrThrow(p.data.siteDomain);
  return view(await db.widget.update({ where: { id: w.id }, data }));
}

export async function deleteWidget(userId: string, id: string): Promise<void> {
  const w = await ownWidget(userId, id);
  await db.widget.delete({ where: { id: w.id } }); // load rows go with it (cascade)
}

export type WidgetLookup = { state: "active"; widget: Widget } | { state: "inactive"; reason: "unknown" | "disabled" | "wrong_tool" };

/** Resolves the `w` parameter of an embed URL. Anything but an enabled widget for this exact tool is inactive. */
export async function resolveWidget(id: string, toolSlug: string): Promise<WidgetLookup> {
  if (!WIDGET_ID_RE.test(id)) return { state: "inactive", reason: "unknown" };
  const w = await db.widget.findUnique({ where: { publicId: id } });
  if (!w) return { state: "inactive", reason: "unknown" };
  if (w.disabledAt) return { state: "inactive", reason: "disabled" };
  if (w.toolSlug !== toolSlug) return { state: "inactive", reason: "wrong_tool" };
  return { state: "active", widget: w };
}

function ownHosts(): Set<string> {
  const s = new Set<string>();
  try { const h = new URL(env.origin).hostname.toLowerCase(); s.add(h); s.add(`www.${h}`); } catch { /* origin is validated at start-up */ }
  return s;
}

export type LoadResult = { counted: boolean; refHost?: string; why?: "own_site" | "rate_limited" };

/**
 * Counts one load for a widget: per day (UTC) per referring host. Stores no visitor identifier.
 * - Loads framed by our own site (dashboard preview, gallery) are not counted.
 * - At most WIDGET_LOADS_PER_IP_PER_MIN loads per hashed address per widget per minute are counted.
 * - At most WIDGET_REF_HOSTS_PER_DAY distinct hosts per widget per day; further hosts are summed under "other".
 */
export async function recordWidgetLoad(widget: Pick<Widget, "id">, o: { referer: string | null | undefined; ip: string }): Promise<LoadResult> {
  let refHost = refHostOf(o.referer);
  if (refHost && ownHosts().has(refHost)) return { counted: false, why: "own_site" };
  const rl = await rateLimit(`wl:${widget.id}:${ipHash(o.ip)}`, WIDGET_LOADS_PER_IP_PER_MIN, 60);
  if (!rl.ok) return { counted: false, why: "rate_limited" };
  const day = today();
  // Sentinel never collides with a real hostname because refHostOf() only returns hostname characters and
  // "other" has no dot; a site literally named "other" is folded into the same bucket, which is harmless.
  const known = await db.widgetLoad.findUnique({ where: { widgetId_day_refHost: { widgetId: widget.id, day, refHost } }, select: { loads: true } });
  if (!known) {
    const distinct = await db.widgetLoad.count({ where: { widgetId: widget.id, day, refHost: { not: WIDGET_OTHER_HOST } } });
    if (distinct >= WIDGET_REF_HOSTS_PER_DAY) refHost = WIDGET_OTHER_HOST;
  }
  await db.$executeRaw`
    INSERT INTO "WidgetLoad" ("widgetId", "day", "refHost", "loads") VALUES (${widget.id}, ${day}::date, ${refHost}, 1)
    ON CONFLICT ("widgetId", "day", "refHost") DO UPDATE SET "loads" = "WidgetLoad"."loads" + 1`;
  return { counted: true, refHost };
}

export const hostLabel = (h: string) => (h === "" ? "Unknown (no referrer sent)" : h === WIDGET_OTHER_HOST ? "Other hosts (over the daily cap)" : h);

/* ─────────────────────────────── Admin ─────────────────────────────── */

export async function adminWidgetKpis() {
  const since30 = daysAgo(29), since7 = daysAgo(6);
  const [widgets, disabled, active7, loads30, hosts] = await Promise.all([
    db.widget.count(),
    db.widget.count({ where: { disabledAt: { not: null } } }),
    db.widgetLoad.findMany({ where: { day: { gte: since7 } }, distinct: ["widgetId"], select: { widgetId: true } }),
    db.widgetLoad.aggregate({ where: { day: { gte: since30 } }, _sum: { loads: true } }),
    db.widgetLoad.groupBy({ by: ["refHost"], where: { day: { gte: since30 } }, _sum: { loads: true }, orderBy: { _sum: { loads: "desc" } }, take: 15 }),
  ]);
  return { widgets, disabled, active7: active7.length, loads30: loads30._sum.loads ?? 0, topHosts: hosts.map((h) => ({ host: h.refHost, loads: h._sum.loads ?? 0 })) };
}

export type AdminWidgetFilter = { q?: string; status?: "active7" | "disabled" | "enabled" | "noloads" | ""; host?: string; tool?: string; sort?: "loads" | "new" | "" };
export type AdminWidgetRow = Widget & { owner: { id: string; personaName: string; steamId: string; state: string } | null; loads30: number; loads7: number; topHost: string | null };

/** All widgets with 30-day load totals. Filtering and sorting happen in memory: the table is small (20 per account). */
export async function adminListWidgets(f: AdminWidgetFilter, page: { skip: number; take: number }): Promise<{ rows: AdminWidgetRow[]; total: number }> {
  const q = (f.q ?? "").trim();
  const ws = await db.widget.findMany({
    where: {
      ...(f.tool ? { toolSlug: f.tool } : {}),
      ...(f.status === "disabled" ? { disabledAt: { not: null } } : f.status === "enabled" ? { disabledAt: null } : {}),
      ...(q ? { OR: [{ publicId: { contains: q.toUpperCase() } }, { name: { contains: q, mode: "insensitive" } }, { siteDomain: { contains: q.toLowerCase() } }, { toolSlug: { contains: q.toLowerCase() } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });
  const ids = ws.map((w) => w.id);
  const loads = ids.length ? await db.widgetLoad.findMany({ where: { widgetId: { in: ids }, day: { gte: daysAgo(29) } } }) : [];
  const since7 = daysAgo(6).getTime();
  const agg = new Map<string, { l30: number; l7: number; hosts: Map<string, number> }>();
  for (const r of loads) {
    const a = agg.get(r.widgetId) ?? { l30: 0, l7: 0, hosts: new Map<string, number>() };
    a.l30 += r.loads;
    if (r.day.getTime() >= since7) a.l7 += r.loads;
    a.hosts.set(r.refHost, (a.hosts.get(r.refHost) ?? 0) + r.loads);
    agg.set(r.widgetId, a);
  }
  let rows = ws.map((w) => {
    const a = agg.get(w.id);
    const top = a ? [...a.hosts.entries()].filter(([h]) => h !== "").sort((x, y) => y[1] - x[1])[0]?.[0] ?? null : null;
    return { ...w, owner: null as AdminWidgetRow["owner"], loads30: a?.l30 ?? 0, loads7: a?.l7 ?? 0, topHost: top, hosts: a?.hosts };
  });
  if (f.status === "active7") rows = rows.filter((r) => r.loads7 > 0);
  if (f.status === "noloads") rows = rows.filter((r) => r.loads30 === 0);
  if (f.host !== undefined && f.host !== null && f.host !== "") { const h = f.host === "(unknown)" ? "" : f.host.toLowerCase(); rows = rows.filter((r) => r.hosts?.has(h)); }
  if (f.sort === "loads") rows.sort((a, b) => b.loads30 - a.loads30 || b.createdAt.getTime() - a.createdAt.getTime());
  const total = rows.length;
  const slice = rows.slice(page.skip, page.skip + page.take);
  const owners = slice.length ? await db.user.findMany({ where: { id: { in: [...new Set(slice.map((r) => r.userId))] } }, select: { id: true, personaName: true, steamId: true, state: true } }) : [];
  const byId = new Map(owners.map((o) => [o.id, o]));
  return { total, rows: slice.map(({ hosts: _hosts, ...r }) => ({ ...r, owner: byId.get(r.userId) ?? null })) };
}

/** Staff switch for an abusive widget. Returns before/after for the audit entry written by the route. */
export async function adminSetWidgetDisabled(id: string, disabled: boolean, reason: string) {
  const w = await db.widget.findUnique({ where: { id } });
  if (!w) throw new HttpError(404, "Widget not found.", "not_found");
  if (disabled === !!w.disabledAt) throw new HttpError(409, disabled ? "This widget is already disabled." : "This widget is already enabled.", "already");
  const after = await db.widget.update({ where: { id }, data: disabled ? { disabledAt: new Date(), disabledReason: reason } : { disabledAt: null, disabledReason: null } });
  return {
    before: { publicId: w.publicId, disabledAt: w.disabledAt, disabledReason: w.disabledReason },
    after: { publicId: after.publicId, disabledAt: after.disabledAt, disabledReason: after.disabledReason },
    widget: after,
  };
}
