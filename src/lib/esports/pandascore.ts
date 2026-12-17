import { z } from "zod";
import { env } from "../env";
import { providerFetch } from "../usage";

/**
 * Server-side PandaScore client for professional Counter-Strike 2 fixtures (REST, Bearer token).
 *
 * Used only by the background jobs in ./sync.ts. Pages never call it: they read the cached rows.
 * CS2 lives under the /csgo/ endpoints; `filter[videogame_title]=cs-2` keeps CS:GO history out.
 * The free "fixtures" plan covers schedules, results, tournaments and teams. Live in-game and detailed post-game
 * statistics are paid features, so we neither request nor display them; any endpoint that answers 401/403 is
 * reported as `forbidden`/`unauthorized` and skipped without retrying.
 */
export const PANDASCORE_BASE = "https://api.pandascore.co";
export const PROVIDER = "pandascore";
export const PAGE_SIZE = 100;

// ——— Schemas: only the fields we store. Unknown fields are stripped; malformed items are dropped one by one. ———

const str = z.string().trim().min(1).max(300);
const optStr = z.string().max(300).nullish().transform((v) => (v && v.trim() ? v.trim() : null));
const isoDate = z.string().nullish().transform((v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v) : null));
const httpsUrl = z.string().max(800).nullish().transform((v) => (v && /^https:\/\/[^\s<>"]+$/.test(v) ? v : null));
const slug = z.string().max(200).nullish().transform((v) => (v && /^[a-z0-9][a-z0-9_-]*$/i.test(v) ? v.toLowerCase() : null));

export const TeamLiteSchema = z.object({
  id: z.number().int().positive(),
  name: str,
  acronym: optStr,
  slug,
  image_url: httpsUrl,
  location: optStr,
});

const StreamSchema = z.object({
  raw_url: httpsUrl,
  language: z.string().max(12).nullish(),
  main: z.boolean().nullish(),
  official: z.boolean().nullish(),
});

const TIERS = ["s", "a", "b", "c", "d", "unranked"] as const;
const tier = z.string().nullish().transform((v) => (v && (TIERS as readonly string[]).includes(v.toLowerCase()) ? v.toLowerCase() : null));

export const MatchSchema = z.object({
  sport: z.enum(["esports", "cs2"]).optional(),
  // The /csgo endpoint is already filtered to cs-2. Enforce provided game labels too.
  videogame: z.object({ slug: z.enum(["cs-go", "csgo", "cs2", "cs-2", "counter-strike"]).optional() }).nullish(),
  videogame_title: z.union([z.object({ slug: z.enum(["cs-2", "cs2"]) }), z.enum(["cs-2", "cs2"])]).nullish(),
  id: z.number().int().positive(),
  name: str,
  slug,
  status: z.enum(["not_started", "running", "finished", "canceled", "postponed"]),
  scheduled_at: isoDate,
  begin_at: isoDate,
  end_at: isoDate,
  number_of_games: z.number().int().min(0).max(99).nullish(),
  match_type: optStr,
  forfeit: z.boolean().nullish(),
  draw: z.boolean().nullish(),
  winner_id: z.number().int().nullish(),
  modified_at: isoDate,
  opponents: z.array(z.object({ type: z.string().nullish(), opponent: TeamLiteSchema })).max(2).nullish(),
  results: z.array(z.object({ team_id: z.number().int().nullish(), score: z.number().int().min(0).max(99) })).nullish(),
  streams_list: z.array(StreamSchema).nullish(),
  tournament: z.object({ id: z.number().int().positive(), name: optStr, slug, tier }).nullish(),
  league: z.object({ id: z.number().int(), name: optStr, slug }).nullish(),
  serie: z.object({ id: z.number().int(), full_name: optStr, name: optStr }).nullish(),
}).transform(({ videogame: _game, videogame_title: _title, sport: _sport, ...match }) => match);
export type PsMatch = z.output<typeof MatchSchema>;

export const TournamentSchema = z.object({
  id: z.number().int().positive(),
  name: str,
  slug: z.string().max(200).regex(/^[a-z0-9][a-z0-9_-]*$/i).transform((v) => v.toLowerCase()),
  begin_at: isoDate,
  end_at: isoDate,
  tier,
  prizepool: optStr,
  region: optStr,
  country: optStr,
  type: optStr,
  winner_id: z.number().int().nullish(),
  modified_at: isoDate,
  league: z.object({ id: z.number().int(), name: optStr, slug }).nullish(),
  serie: z.object({ id: z.number().int(), full_name: optStr, name: optStr }).nullish(),
  teams: z.array(z.unknown()).nullish(),
});
export type PsTournament = Omit<z.output<typeof TournamentSchema>, "teams"> & { teams: z.output<typeof TeamLiteSchema>[] };

export const PlayerSchema = z.object({
  id: z.number().int().positive(),
  name: str,
  first_name: optStr,
  last_name: optStr,
  nationality: z.string().max(8).nullish(),
  role: optStr,
  active: z.boolean().nullish(),
});

export const TeamSchema = TeamLiteSchema.extend({
  slug: z.string().max(200).regex(/^[a-z0-9][a-z0-9_-]*$/i).transform((v) => v.toLowerCase()),
  modified_at: isoDate,
  players: z.array(z.unknown()).nullish(),
});
export type PsPlayer = z.output<typeof PlayerSchema>;
export type PsTeam = Omit<z.output<typeof TeamSchema>, "players"> & { players: PsPlayer[] };

/** Parses each element on its own so one malformed item never discards the rest. */
function parseEach<T>(schema: z.ZodType<T>, items: unknown[]): { ok: T[]; dropped: number } {
  const ok: T[] = [];
  let dropped = 0;
  for (const it of items) {
    const r = schema.safeParse(it);
    if (r.success) ok.push(r.data);
    else dropped++;
  }
  return { ok, dropped };
}

export function parseMatches(body: unknown) {
  return Array.isArray(body) ? parseEach(MatchSchema, body) : null;
}

export function parseTournaments(body: unknown): { ok: PsTournament[]; dropped: number } | null {
  if (!Array.isArray(body)) return null;
  const r = parseEach(TournamentSchema, body);
  return { dropped: r.dropped, ok: r.ok.map((t) => ({ ...t, teams: parseEach(TeamLiteSchema, t.teams ?? []).ok })) };
}

export function parseTeams(body: unknown): { ok: PsTeam[]; dropped: number } | null {
  if (!Array.isArray(body)) return null;
  const r = parseEach(TeamSchema, body);
  // Former players stay in PandaScore's list with active=false on some plans; we only show the current roster.
  return { dropped: r.dropped, ok: r.ok.map((t) => ({ ...t, players: parseEach(PlayerSchema, t.players ?? []).ok.filter((p) => p.active !== false) })) };
}

/** Official broadcasts only: entries flagged `official: true` with an https URL. Never scraped or guessed. */
export function officialStreams(m: PsMatch): { url: string; language: string | null; main: boolean }[] {
  const out: { url: string; language: string | null; main: boolean }[] = [];
  for (const s of m.streams_list ?? []) {
    if (s.official !== true || !s.raw_url) continue;
    if (out.some((o) => o.url === s.raw_url)) continue;
    out.push({ url: s.raw_url, language: s.language && /^[a-z]{2}(-[a-z0-9]{2,4})?$/i.test(s.language) ? s.language.toLowerCase() : null, main: s.main === true });
  }
  return out.slice(0, 6);
}

// ——— HTTP ———

export type FetchFailure = "no_token" | "unauthorized" | "forbidden" | "not_found" | "http_error" | "invalid_body" | "network";
export type FetchResult<T> = { ok: true; items: T[]; dropped: number } | { ok: false; reason: FetchFailure; status?: number };

/** Exact endpoint paths we call. Anything else is rejected so a bug can never send the token to another host. */
export type Endpoint =
  | "/csgo/matches/upcoming" | "/csgo/matches/running" | "/csgo/matches/past"
  | "/csgo/tournaments/upcoming" | "/csgo/tournaments/running" | "/csgo/tournaments/past"
  | "/csgo/teams";

export function buildUrl(endpoint: Endpoint, params: Record<string, string | number> = {}): string {
  const u = new URL(endpoint, PANDASCORE_BASE);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  return u.toString();
}

async function getJson(endpoint: Endpoint, params: Record<string, string | number>): Promise<{ ok: true; body: unknown } | { ok: false; reason: FetchFailure; status?: number }> {
  const token = env.pandascoreToken;
  if (!token) return { ok: false, reason: "no_token" };
  let res: Response;
  try {
    res = await providerFetch(PROVIDER, buildUrl(endpoint, params), { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }, { timeoutMs: 15_000, retries: 2 });
  } catch {
    // 5xx/429/timeouts after retries; providerFetch already logged (the token is a header and never logged).
    return { ok: false, reason: "network" };
  }
  if (res.status === 401) return { ok: false, reason: "unauthorized", status: 401 };
  if (res.status === 403) return { ok: false, reason: "forbidden", status: 403 };
  if (res.status === 404) return { ok: false, reason: "not_found", status: 404 };
  if (!res.ok) return { ok: false, reason: "http_error", status: res.status };
  try {
    return { ok: true, body: await res.json() };
  } catch {
    return { ok: false, reason: "invalid_body", status: res.status };
  }
}

/** Fetches up to `maxPages` pages; stops at the first short page. A failed later page keeps the earlier ones. */
async function fetchList<T>(endpoint: Endpoint, params: Record<string, string | number>, parse: (b: unknown) => { ok: T[]; dropped: number } | null, maxPages: number): Promise<FetchResult<T>> {
  const items: T[] = [];
  let dropped = 0;
  for (let page = 1; page <= maxPages; page++) {
    const r = await getJson(endpoint, { ...params, "page[size]": PAGE_SIZE, "page[number]": page });
    if (!r.ok) return page === 1 ? r : { ok: true, items, dropped };
    const parsed = parse(r.body);
    if (!parsed) return page === 1 ? { ok: false, reason: "invalid_body" } : { ok: true, items, dropped };
    const raw = Array.isArray(r.body) ? r.body.length : 0;
    // A non-empty page where every item fails validation means the schema changed: treat as a failure.
    if (raw > 0 && parsed.ok.length === 0) return page === 1 ? { ok: false, reason: "invalid_body" } : { ok: true, items, dropped };
    items.push(...parsed.ok);
    dropped += parsed.dropped;
    if (raw < PAGE_SIZE) break;
  }
  return { ok: true, items, dropped };
}

const CS2 = { "filter[videogame_title]": "cs-2" };

export function fetchMatches(kind: "upcoming" | "running" | "past", opts: { since?: Date; maxPages?: number } = {}) {
  const params: Record<string, string | number> = { ...CS2, sort: kind === "past" ? "-scheduled_at" : "scheduled_at" };
  if (kind === "past" && opts.since) params["range[scheduled_at]"] = `${opts.since.toISOString()},${new Date().toISOString()}`;
  return fetchList(`/csgo/matches/${kind}`, params, parseMatches, opts.maxPages ?? (kind === "running" ? 1 : 2));
}

export function fetchTournaments(kind: "upcoming" | "running" | "past", opts: { maxPages?: number } = {}) {
  return fetchList(`/csgo/tournaments/${kind}`, { ...CS2, sort: kind === "past" ? "-end_at" : "begin_at" }, parseTournaments, opts.maxPages ?? (kind === "past" ? 1 : 2));
}

/** Teams by PandaScore id, up to 100 per request (players are embedded in the team object). */
export function fetchTeamsByIds(ids: number[]) {
  const clean = [...new Set(ids.filter((i) => Number.isInteger(i) && i > 0))].slice(0, PAGE_SIZE);
  if (!clean.length) return Promise.resolve({ ok: true, items: [], dropped: 0 } as FetchResult<PsTeam>);
  return fetchList("/csgo/teams", { "filter[id]": clean.join(",") }, parseTeams, 1);
}
