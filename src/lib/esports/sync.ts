import type { Prisma } from "@prisma/client";
import { db } from "../db";
import {
  fetchMatches, fetchTeamsByIds, fetchTournaments, officialStreams,
  type FetchFailure, type FetchResult, type PsMatch, type PsTeam, type PsTournament,
} from "./pandascore";

/**
 * Background sync from PandaScore into EsportsMatch / EsportsTournament / EsportsTeam.
 *
 * Rules:
 *  - Only upserts. A failed, empty or invalid response never deletes or blanks a stored row.
 *  - Within a row, a non-empty list (opponents, results, streams, teams, roster) is never replaced by an empty one,
 *    and a row is never replaced by an older copy (PandaScore `modified_at`).
 *  - Every run records last attempt, last success, records updated and the failure reason in a Setting row
 *    (`esports.status.<kind>`), the same way prices.refresh records `prices.skinport.last`.
 *  - Transient failures (network, 5xx, 429, invalid body) throw after recording, so the job queue's exponential
 *    backoff applies. Auth/plan failures (401/403/404) and a missing token are recorded and do not retry.
 */

export type SyncKind = "matches" | "tournaments" | "teams";
export const STATUS_KEY = (k: SyncKind) => `esports.status.${k}`;

export type SyncStatus = {
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  /** Rows written by the last successful run. */
  recordsUpdated: number;
  /** Null when the last attempt fully succeeded. */
  failure: string | null;
  /** Per endpoint reason of the last attempt, e.g. { "matches/past": "forbidden" }. */
  endpoints: Record<string, FetchFailure | "ok">;
};

const EMPTY_STATUS: SyncStatus = { lastAttemptAt: null, lastSuccessAt: null, recordsUpdated: 0, failure: null, endpoints: {} };

export async function readStatus(kind: SyncKind): Promise<SyncStatus> {
  const row = await db.setting.findUnique({ where: { key: STATUS_KEY(kind) } }).catch(() => null);
  return { ...EMPTY_STATUS, ...((row?.value ?? {}) as Partial<SyncStatus>) };
}

async function writeStatus(kind: SyncKind, patch: Partial<SyncStatus>) {
  const value = { ...(await readStatus(kind)), ...patch } as unknown as Prisma.InputJsonValue;
  await db.setting.upsert({ where: { key: STATUS_KEY(kind) }, create: { key: STATUS_KEY(kind), value }, update: { value } });
}

const TRANSIENT: FetchFailure[] = ["network", "http_error", "invalid_body"];

type Outcome = { ran: Record<string, FetchFailure | "ok">; written: number; dropped: number };

/** Records the run and decides whether to throw (transient failure with nothing written) or return. */
async function finish(kind: SyncKind, o: Outcome, startedAt: Date): Promise<Record<string, unknown>> {
  const reasons = Object.entries(o.ran).filter(([, r]) => r !== "ok") as [string, FetchFailure][];
  const anyOk = Object.values(o.ran).some((r) => r === "ok");
  const failure = reasons.length ? reasons.map(([e, r]) => `${e}: ${r}`).join("; ") : null;
  if (reasons.length && reasons.every(([, r]) => r === "no_token")) {
    await writeStatus(kind, { lastAttemptAt: startedAt.toISOString(), failure: "PANDASCORE_API_TOKEN not configured", endpoints: o.ran });
    return { skipped: "PANDASCORE_API_TOKEN not configured" };
  }
  if (anyOk) {
    await writeStatus(kind, { lastAttemptAt: startedAt.toISOString(), lastSuccessAt: new Date().toISOString(), recordsUpdated: o.written, failure, endpoints: o.ran });
    return { written: o.written, dropped: o.dropped, ...(failure ? { partial: failure } : {}) };
  }
  await writeStatus(kind, { lastAttemptAt: startedAt.toISOString(), failure, endpoints: o.ran });
  if (reasons.some(([, r]) => TRANSIENT.includes(r))) throw new Error(`pandascore ${kind}: ${failure}`);
  return { failed: failure };
}

function track<T>(o: Outcome, name: string, r: FetchResult<T>): T[] {
  o.ran[name] = r.ok ? "ok" : r.reason;
  if (!r.ok) return [];
  o.dropped += r.dropped;
  return r.items;
}

type TeamLite = { id: number; name: string; acronym: string | null; slug: string | null; imageUrl: string | null };
const lite = (t: { id: number; name: string; acronym: string | null; slug: string | null; image_url: string | null }): TeamLite => ({ id: t.id, name: t.name, acronym: t.acronym, slug: t.slug, imageUrl: t.image_url });
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Keeps a stored non-empty list when the new one is empty. */
const keep = <T>(next: T[], prev: unknown): T[] | unknown[] => (next.length === 0 && arr(prev).length > 0 ? arr(prev) : next);
const newer = (incoming: Date | null, stored: Date | null | undefined) => !stored || !incoming || incoming >= stored;

/** Unique-slug guard: a slug already used by another id gets the id appended. */
async function freeSlug(model: "team" | "tournament", slug: string, id: number): Promise<string> {
  const other = model === "team"
    ? await db.esportsTeam.findUnique({ where: { slug }, select: { id: true } })
    : await db.esportsTournament.findUnique({ where: { slug }, select: { id: true } });
  return other && other.id !== id ? `${slug}-${id}` : slug;
}

/** Creates minimal team rows from match/tournament opponents so team pages exist before the roster sync runs. */
async function upsertTeamLites(teams: TeamLite[], now: Date): Promise<number> {
  const byId = new Map(teams.filter((t) => t.slug).map((t) => [t.id, t]));
  if (!byId.size) return 0;
  const existing = new Set((await db.esportsTeam.findMany({ where: { id: { in: [...byId.keys()] } }, select: { id: true } })).map((r) => r.id));
  let n = 0;
  for (const t of byId.values()) {
    if (existing.has(t.id)) {
      await db.esportsTeam.update({ where: { id: t.id }, data: { name: t.name, ...(t.acronym ? { acronym: t.acronym } : {}), ...(t.imageUrl ? { imageUrl: t.imageUrl } : {}) } });
    } else {
      await db.esportsTeam.create({ data: { id: t.id, slug: await freeSlug("team", t.slug!, t.id), name: t.name, acronym: t.acronym, imageUrl: t.imageUrl, fetchedAt: now } });
    }
    n++;
  }
  return n;
}

export function matchRow(m: PsMatch) {
  const opponents = (m.opponents ?? []).map((o) => lite(o.opponent));
  return {
    slug: m.slug,
    name: m.name,
    status: m.status,
    scheduledAt: m.scheduled_at ?? m.begin_at,
    beginAt: m.begin_at,
    endAt: m.end_at,
    numberOfGames: m.number_of_games ?? null,
    matchType: m.match_type,
    tournamentId: m.tournament?.id ?? null,
    tournamentSlug: m.tournament?.slug ?? null,
    tournamentName: m.tournament?.name ?? null,
    leagueName: m.league?.name ?? null,
    serieName: m.serie?.full_name ?? m.serie?.name ?? null,
    tier: m.tournament?.tier ?? null,
    opponents,
    results: (m.results ?? []).filter((r) => r.team_id).map((r) => ({ teamId: r.team_id!, score: r.score })),
    winnerId: m.winner_id ?? null,
    forfeit: m.forfeit === true,
    draw: m.draw === true,
    streams: officialStreams(m),
    teamIds: opponents.map((o) => o.id),
    modifiedAt: m.modified_at,
  };
}

export async function upsertMatches(items: PsMatch[], now = new Date()): Promise<number> {
  const uniq = [...new Map(items.map((m) => [m.id, m])).values()];
  if (!uniq.length) return 0;
  const prev = new Map((await db.esportsMatch.findMany({ where: { id: { in: uniq.map((m) => m.id) } } })).map((r) => [r.id, r]));
  let n = 0;
  for (const m of uniq) {
    const row = matchRow(m);
    const p = prev.get(m.id);
    if (p && !newer(row.modifiedAt, p.modifiedAt)) continue;
    const data = {
      ...row,
      opponents: keep(row.opponents, p?.opponents) as Prisma.InputJsonValue,
      results: keep(row.results, p?.results) as Prisma.InputJsonValue,
      streams: keep(row.streams, p?.streams) as Prisma.InputJsonValue,
      teamIds: row.teamIds.length ? row.teamIds : (p?.teamIds ?? []),
      fetchedAt: now,
    };
    await db.esportsMatch.upsert({ where: { id: m.id }, create: { id: m.id, ...data }, update: data });
    n++;
  }
  await upsertTeamLites(uniq.flatMap((m) => (m.opponents ?? []).map((o) => lite(o.opponent))), now);
  return n;
}

export async function upsertTournaments(items: PsTournament[], now = new Date()): Promise<number> {
  const uniq = [...new Map(items.map((t) => [t.id, t])).values()];
  if (!uniq.length) return 0;
  const prev = new Map((await db.esportsTournament.findMany({ where: { id: { in: uniq.map((t) => t.id) } } })).map((r) => [r.id, r]));
  let n = 0;
  for (const t of uniq) {
    const p = prev.get(t.id);
    if (p && !newer(t.modified_at, p.modifiedAt)) continue;
    const teams = t.teams.map(lite);
    const data = {
      slug: p?.slug ?? (await freeSlug("tournament", t.slug, t.id)),
      name: t.name,
      leagueName: t.league?.name ?? null,
      leagueSlug: t.league?.slug ?? null,
      serieName: t.serie?.full_name ?? t.serie?.name ?? null,
      tier: t.tier ?? p?.tier ?? null,
      prizepool: t.prizepool ?? p?.prizepool ?? null,
      region: t.region,
      country: t.country,
      eventType: t.type,
      beginAt: t.begin_at,
      endAt: t.end_at,
      winnerId: t.winner_id ?? null,
      teams: keep(teams, p?.teams) as Prisma.InputJsonValue,
      modifiedAt: t.modified_at,
      fetchedAt: now,
    };
    await db.esportsTournament.upsert({ where: { id: t.id }, create: { id: t.id, ...data }, update: data });
    n++;
  }
  await upsertTeamLites(uniq.flatMap((t) => t.teams.map(lite)), now);
  return n;
}

export async function upsertTeams(items: PsTeam[], now = new Date()): Promise<number> {
  const uniq = [...new Map(items.map((t) => [t.id, t])).values()];
  if (!uniq.length) return 0;
  const prev = new Map((await db.esportsTeam.findMany({ where: { id: { in: uniq.map((t) => t.id) } } })).map((r) => [r.id, r]));
  let n = 0;
  for (const t of uniq) {
    const p = prev.get(t.id);
    const players = t.players.map((pl) => ({ id: pl.id, name: pl.name, firstName: pl.first_name, lastName: pl.last_name, nationality: pl.nationality ?? null, role: pl.role }));
    const data = {
      slug: p?.slug ?? (await freeSlug("team", t.slug, t.id)),
      name: t.name,
      acronym: t.acronym ?? p?.acronym ?? null,
      location: t.location ?? p?.location ?? null,
      imageUrl: t.image_url ?? p?.imageUrl ?? null,
      players: keep(players, p?.players) as Prisma.InputJsonValue,
      modifiedAt: t.modified_at,
      fetchedAt: now,
    };
    await db.esportsTeam.upsert({ where: { id: t.id }, create: { id: t.id, ...data }, update: data });
    n++;
  }
  return n;
}

/** Every 30 minutes: live, upcoming and the last three days of results. About 4–5 requests per run. */
export async function syncMatches(): Promise<Record<string, unknown>> {
  const startedAt = new Date();
  const o: Outcome = { ran: {}, written: 0, dropped: 0 };
  const items = [
    ...track(o, "matches/running", await fetchMatches("running")),
    ...track(o, "matches/upcoming", await fetchMatches("upcoming")),
    ...track(o, "matches/past", await fetchMatches("past", { since: new Date(Date.now() - 3 * 86400_000) })),
  ];
  o.written = await upsertMatches(items);
  return finish("matches", o, startedAt);
}

/** Every 6 hours: running, upcoming and recently finished tournaments. */
export async function syncTournaments(): Promise<Record<string, unknown>> {
  const startedAt = new Date();
  const o: Outcome = { ran: {}, written: 0, dropped: 0 };
  const items = [
    ...track(o, "tournaments/running", await fetchTournaments("running")),
    ...track(o, "tournaments/upcoming", await fetchTournaments("upcoming")),
    ...track(o, "tournaments/past", await fetchTournaments("past")),
  ];
  o.written = await upsertTournaments(items);
  return finish("tournaments", o, startedAt);
}

/** Every 6 hours: rosters for teams seen in stored matches, stalest first, at most `maxRequests` × 100 teams. */
export async function syncTeams(opts: { maxRequests?: number } = {}): Promise<Record<string, unknown>> {
  const startedAt = new Date();
  const o: Outcome = { ran: {}, written: 0, dropped: 0 };
  const since = new Date(Date.now() - 90 * 86400_000);
  const recent = await db.esportsMatch.findMany({ where: { scheduledAt: { gte: since } }, select: { teamIds: true } });
  const wanted = new Set(recent.flatMap((m) => m.teamIds));
  if (!wanted.size) {
    await writeStatus("teams", { lastAttemptAt: startedAt.toISOString(), failure: null, endpoints: {} });
    return { skipped: "no teams in stored matches yet" };
  }
  const stale = await db.esportsTeam.findMany({ where: { id: { in: [...wanted] } }, select: { id: true, fetchedAt: true, players: true } });
  const known = new Map(stale.map((t) => [t.id, t]));
  // Teams never enriched (empty roster) first, then oldest fetch first.
  const order = [...wanted].sort((a, b) => {
    const ta = known.get(a), tb = known.get(b);
    const ea = arr(ta?.players).length === 0 ? 0 : 1, eb = arr(tb?.players).length === 0 ? 0 : 1;
    return ea - eb || (ta?.fetchedAt.getTime() ?? 0) - (tb?.fetchedAt.getTime() ?? 0);
  });
  const items: PsTeam[] = [];
  for (let i = 0, req = 0; i < order.length && req < (opts.maxRequests ?? 3); i += 100, req++) {
    items.push(...track(o, `teams#${req + 1}`, await fetchTeamsByIds(order.slice(i, i + 100))));
  }
  o.written = await upsertTeams(items);
  return finish("teams", o, startedAt);
}
