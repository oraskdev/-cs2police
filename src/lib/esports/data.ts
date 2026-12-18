import regions from "./regions.json";
import { digest } from "../page-revisions";
import type { EsportsMatch, EsportsTeam, EsportsTournament } from "@prisma/client";
import { db } from "../db";
import { readStatus } from "./sync";

/** Read-only access for public pages. Never calls PandaScore; everything comes from the cached rows. */

export type TeamRef = { id: number; name: string; acronym: string | null; slug: string | null; imageUrl: string | null };
export type Player = { id: number; name: string; firstName: string | null; lastName: string | null; nationality: string | null; role: string | null };
export type Stream = { url: string; language: string | null; main: boolean };

/** Serializable match for client components. Dates are ISO strings. */
export type MatchView = {
  predictionPreview?: boolean;
  id: number;
  name: string;
  status: string;
  at: string | null;
  endAt: string | null;
  bestOf: number | null;
  tournament: { id: number | null; name: string | null; slug: string | null; leagueName: string | null; serieName: string | null; tier: string | null };
  opponents: (TeamRef & { score: number | null; winner: boolean; href: string | null })[];
  streams: Stream[];
  forfeit: boolean;
  draw: boolean;
};

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const TIER_LABEL: Record<string, string> = { s: "S-tier", a: "A-tier", b: "B-tier", c: "C-tier", d: "D-tier", unranked: "Unranked" };
export const PANDASCORE_CREDIT = { label: "PandaScore", url: "https://pandascore.co/" } as const;

export function toView(m: EsportsMatch, teamSlugs: Map<number, string> = new Map(), tournamentSlugs: Map<number, string> = new Map()): MatchView {
  const results = arr<{ teamId: number; score: number }>(m.results);
  return {
    id: m.id,
    name: m.name,
    status: m.status,
    at: (m.beginAt && m.status !== "not_started" ? m.beginAt : m.scheduledAt)?.toISOString() ?? null,
    endAt: m.endAt?.toISOString() ?? null,
    bestOf: m.matchType === "best_of" ? m.numberOfGames : null,
    tournament: { id: m.tournamentId, name: m.tournamentName, slug: m.tournamentId ? tournamentSlugs.get(m.tournamentId) ?? null : null, leagueName: m.leagueName, serieName: m.serieName, tier: m.tier },
    opponents: arr<TeamRef>(m.opponents).map((o) => {
      const slug = teamSlugs.get(o.id) ?? null;
      return { ...o, score: results.find((r) => r.teamId === o.id)?.score ?? null, winner: m.winnerId === o.id, href: slug ? `/esports/teams/${slug}` : null };
    }),
    streams: m.status === "finished" || m.status === "canceled" ? [] : arr<Stream>(m.streams),
    forfeit: m.forfeit,
    draw: m.draw,
  };
}

// The schedule keeps delayed games for six hours. Forecasts close at the scheduled start.
// Share the same ordered window with the hub so every preview has a real destination.
export function previewWindow(now: Date) {
  return {
    where: { status: "not_started", scheduledAt: { gt: now, lte: new Date(+now + 21 * 86400_000) } },
    orderBy: [{ scheduledAt: "asc" as const }, { id: "asc" as const }],
    take: 150,
  };
}

/** Resolves stored team/tournament slugs so match rows link only to pages that exist. */
export async function toViews(rows: EsportsMatch[]): Promise<MatchView[]> {
  const teamIds = [...new Set(rows.flatMap((r) => r.teamIds))];
  const tIds = [...new Set(rows.map((r) => r.tournamentId).filter((v): v is number => v !== null))];
  const now = new Date();
  const [previews, teams, tours] = await Promise.all([
    rows.some(m => m.status === "not_started" && m.scheduledAt && m.scheduledAt > now)
      ? db.esportsMatch.findMany({ ...previewWindow(now), select: { id: true } }) : [],
    teamIds.length ? db.esportsTeam.findMany({ where: { id: { in: teamIds } }, select: { id: true, slug: true } }) : [],
    tIds.length ? db.esportsTournament.findMany({ where: { id: { in: tIds } }, select: { id: true, slug: true } }) : [],
  ]);
  const ts = new Map(teams.map((t) => [t.id, t.slug]));
  const tt = new Map(tours.map((t) => [t.id, t.slug]));
  const eligible = new Set(previews.map(m => m.id));
  return rows.map((r) => {
    const view = toView(r, ts, tt);
    if (eligible.has(r.id) && r.teamIds.length === 2 && view.opponents.length === 2) view.predictionPreview = true;
    return view;
  });
}

// ——— Indexability: only detail pages with enough real data are indexed and listed in the sitemap. ———

// Pages with one or two matches were ~190-word shells (422 of them earned two search impressions), so a page is indexed
// only once it has a real schedule or results to show. A team list without matches is not enough on its own.
export const MIN_TOURNAMENT_MATCHES = 6;
export const MIN_TEAM_MATCHES = 5;

export function tournamentIndexable(_t: { teams: unknown }, matchCount: number): boolean {
  return matchCount >= MIN_TOURNAMENT_MATCHES;
}
export function teamIndexable(matchCount: number): boolean {
  return matchCount >= MIN_TEAM_MATCHES;
}

// ——— Queries ———

/** Matches marked running more than 12 hours ago are treated as stale, not live. */
const LIVE_WINDOW_MS = 12 * 3600_000;
/** Matches still `not_started` six hours after their slot are not shown as upcoming (the provider will correct them). */
const UPCOMING_GRACE_MS = 6 * 3600_000;

export async function hubData(now = new Date()) {
  const [live, upcoming, recent, status, counts] = await Promise.all([
    db.esportsMatch.findMany({ where: { status: "running", OR: [{ beginAt: { gte: new Date(now.getTime() - LIVE_WINDOW_MS) } }, { beginAt: null, scheduledAt: { gte: new Date(now.getTime() - LIVE_WINDOW_MS) } }] }, orderBy: { scheduledAt: "asc" }, take: 30 }),
    db.esportsMatch.findMany({ where: { status: { in: ["not_started", "postponed"] }, scheduledAt: { gte: new Date(now.getTime() - UPCOMING_GRACE_MS), lte: new Date(now.getTime() + 21 * 86400_000) } }, orderBy: { scheduledAt: "asc" }, take: 200 }),
    db.esportsMatch.findMany({ where: { status: { in: ["finished", "canceled"] }, scheduledAt: { gte: new Date(now.getTime() - 7 * 86400_000) } }, orderBy: { scheduledAt: "desc" }, take: 100 }),
    readStatus("matches"),
    db.esportsMatch.count(),
  ]);
  const [l, u, r] = await Promise.all([toViews(live), toViews(upcoming), toViews(recent)]);
  return { live: l, upcoming: u, recent: r, status, hasAnyData: counts > 0 };
}

export type TournamentCard = { id: number; slug: string; name: string; leagueName: string | null; serieName: string | null; tier: string | null; prizepool: string | null; beginAt: string | null; endAt: string | null; region: string | null; eventType: string | null; teamCount: number };

const card = (t: EsportsTournament): TournamentCard => ({ id: t.id, slug: t.slug, name: t.name, leagueName: t.leagueName, serieName: t.serieName, tier: t.tier, prizepool: t.prizepool, beginAt: t.beginAt?.toISOString() ?? null, endAt: t.endAt?.toISOString() ?? null, region: t.region, eventType: t.eventType, teamCount: arr(t.teams).length });

/** Running, upcoming (next 180 days) and finished in the last 60 days. */
export async function calendarData(now = new Date()) {
  const rows = await db.esportsTournament.findMany({
    where: { OR: [{ endAt: { gte: new Date(now.getTime() - 60 * 86400_000) } }, { endAt: null, beginAt: { gte: new Date(now.getTime() - 60 * 86400_000) } }], beginAt: { lte: new Date(now.getTime() + 180 * 86400_000) } },
    orderBy: [{ beginAt: "asc" }, { id: "asc" }],
    take: 400,
  });
  const t = now.getTime();
  const running: TournamentCard[] = [], upcoming: TournamentCard[] = [], finished: TournamentCard[] = [];
  for (const r of rows) {
    const b = r.beginAt?.getTime(), e = r.endAt?.getTime();
    if (e !== undefined && e < t) finished.push(card(r));
    else if (b !== undefined && b <= t) running.push(card(r));
    else upcoming.push(card(r));
  }
  finished.reverse();
  return { running, upcoming, finished, status: await readStatus("tournaments"), hasAnyData: rows.length > 0 || (await db.esportsTournament.count()) > 0 };
}

export async function tournamentDetail(slug: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,199}$/.test(slug)) return null;
  const t = await db.esportsTournament.findUnique({ where: { slug } });
  if (!t) return null;
  const rows = await db.esportsMatch.findMany({ where: { tournamentId: t.id }, orderBy: { scheduledAt: "asc" }, take: 300 });
  const matches = await toViews(rows);
  const teamRefs = arr<TeamRef>(t.teams);
  const stored = teamRefs.length ? await db.esportsTeam.findMany({ where: { id: { in: teamRefs.map((x) => x.id) } }, select: { id: true, slug: true } }) : [];
  const teams = teamRefs.map((x) => ({ ...x, href: stored.find((s) => s.id === x.id) ? `/esports/teams/${stored.find((s) => s.id === x.id)!.slug}` : null }));
  const winner = t.winnerId ? teams.find((x) => x.id === t.winnerId) ?? null : null;
  return { t, matches, teams, winner, indexable: tournamentIndexable(t, rows.length) };
}

export async function teamDetail(slug: string, now = new Date()) {
  if (!/^[a-z0-9][a-z0-9_-]{0,199}$/.test(slug)) return null;
  const team = await db.esportsTeam.findUnique({ where: { slug } });
  if (!team) return null;
  const [upcomingRows, recentRows, total] = await Promise.all([
    db.esportsMatch.findMany({ where: { teamIds: { has: team.id }, status: { in: ["not_started", "running", "postponed"] }, scheduledAt: { gte: new Date(now.getTime() - LIVE_WINDOW_MS) } }, orderBy: { scheduledAt: "asc" }, take: 20 }),
    db.esportsMatch.findMany({ where: { teamIds: { has: team.id }, status: { in: ["finished", "canceled"] } }, orderBy: { scheduledAt: "desc" }, take: 20 }),
    db.esportsMatch.count({ where: { teamIds: { has: team.id } } }),
  ]);
  const [upcoming, recent] = await Promise.all([toViews(upcomingRows), toViews(recentRows)]);
  return { team, players: arr<Player>(team.players), upcoming, recent, indexable: teamIndexable(total) };
}

/** Indexable detail paths only (for the esports sitemap). */
export async function indexableEsportsPaths() {
  const tours = await db.esportsTournament.findMany({ omit: { fetchedAt: true, updatedAt: true }, orderBy: { id: "asc" }, take: 20000 });
  const teams = await db.esportsTeam.findMany({ omit: { fetchedAt: true, updatedAt: true }, orderBy: { id: "asc" }, take: 20000 });
  // Polling timestamps alone are not edits. Include the scores and schedule on every affected detail page.
  const matches = await db.esportsMatch.findMany({ select: {
    id: true, status: true, tournamentId: true, teamIds: true, results: true, scheduledAt: true, winnerId: true, modifiedAt: true,
  }, orderBy: { id: "asc" } });
  const byTour = new Map<number,string[]>(), byTeam = new Map<number,string[]>();
  function add(map: Map<number,string[]>, id: number, value: string) {
    const items = map.get(id) ?? [];
    items.push(value);
    map.set(id, items);
  }
  for (const m of matches) {
    const hash = digest(m);
    if (m.tournamentId) add(byTour, m.tournamentId, hash);
    for (const id of m.teamIds) add(byTeam, id, hash);
  }
  const out: { path: string; lastmod?: string; revision: string }[] = [];
  if (matches.length) {
    const now = Date.now();
    const upcoming = matches.filter((m) => ["not_started","postponed"].includes(m.status) && m.scheduledAt &&
      m.scheduledAt.getTime() >= now - UPCOMING_GRACE_MS && m.scheduledAt.getTime() <= now + 21 * 86400000);
    out.push({ path: "/esports", revision: digest([matches, upcoming]) });
    if (upcoming.length) for (const r of regions.filter((v) => v.locale === "en")) {
      out.push({ path: "/esports/schedule/" + r.slug, revision: digest([r, upcoming]) });
    }
  }
  if (tours.length) out.push({ path: "/esports/tournaments", revision: digest(tours) });
  for (const t of tours) if (tournamentIndexable(t, byTour.get(t.id)?.length ?? 0)) out.push({
    path: `/esports/tournaments/${t.slug}`, lastmod: t.modifiedAt?.toISOString().slice(0,10), revision: digest([t, byTour.get(t.id)]),
  });
  for (const t of teams) if (teamIndexable(byTeam.get(t.id)?.length ?? 0)) out.push({
    path: `/esports/teams/${t.slug}`, lastmod: t.modifiedAt?.toISOString().slice(0,10), revision: digest([t, byTeam.get(t.id)]),
  });
  return out;
}

export type { EsportsMatch, EsportsTeam, EsportsTournament };
