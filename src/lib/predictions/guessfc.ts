import { z } from "zod";
import { HttpError } from "@/lib/session";

const pct = z.number().finite().min(0).max(100);
const score = z.object({ teamA: z.number().int().nonnegative(), teamB: z.number().int().nonnegative() });
const team = z.object({
  id: z.string().regex(/^t[0-9]+$/),
  name: z.string().min(1).max(120),
  image: z.string().nullish(),
});
const game = z.object({ slug: z.literal("cs2") });
const scope = {
  // Current fixtures inherit the top-level CS2 game. Reject contradictory row metadata.
  game: z.union([game, z.literal("cs2")]).optional(),
  sport: z.enum(["esports", "cs2"]).optional(),
  gameSlug: z.literal("cs2").optional(),
};
const side = z.object({
  name: team.shape.name, rank: z.number().int().positive().nullish(), rating: z.number().finite(),
  mapRecord: z.string().regex(/^\d{1,6}-\d{1,6}$/).nullish(),
  winRate10: pct.nullish(), strengthOfSchedule: z.number().finite().nullish(),
  streak: z.string().regex(/^\d{1,5}[WLD]$/).nullish(),
});
const insights = z.object({
  sides: z.tuple([side, side]).nullish().catch(null),
  headToHead: z.object({ played: z.int().positive(), winsA: z.int().nonnegative(), winsB: z.int().nonnegative() })
    .refine(h => h.winsA + h.winsB <= h.played).nullish().catch(null),
  commonOpponents: z.array(z.object({
    name: team.shape.name, teamA: z.string().max(24).nullable(), teamB: z.string().max(24).nullable(),
  })).max(24).catch([]),
  paths: z.array(z.string().max(600)).max(4).catch([]),
  chances: z.object({ sweepA: pct, sweepB: pct, decider: pct, upset: pct }).nullish().catch(null),
});
const fixture = z
  .object({
    ...scope,
    matchId: z.number().int().positive().max(2147483647),
    beginAt: z.string().datetime({ offset: true }),
    status: z.literal("upcoming"),
    teams: z.tuple([team, team]),
    competition: z.string().max(240),
    format: z.string().max(16).nullable(),
  })
  .refine((m) => m.teams[0].id !== m.teams[1].id);
const response = z.object({
  version: z.literal("v1"),
  game,
  probabilities: z.object({ teamA: pct, teamB: pct, draw: pct.default(0) }),
  mapChance: z.object({ teamA: pct, teamB: pct }).nullish(),
  predictedScore: score.nullish(),
  scorelines: z.array(score.extend({ pct })).max(20).nullish(),
  keyFactors: z.array(z.string().max(600)).max(12).nullish(),
  confidence: z.enum(["Strong", "Lean", "Toss-up"]).nullish().catch(null),
  confidenceScore: pct.nullish().catch(null),
  insights: insights.nullish().catch(null),
  disclaimer: z.string().min(1).max(600),
});
export type Fixture = z.infer<typeof fixture>;
export type Forecast = ReturnType<typeof validateForecast>;

export function enabled() {
  return !!process.env.GUESSFC_API_KEY && process.env.GUESSFC_ENABLED !== "false";
}
export function salesEnabled() {
  return enabled() && process.env.GUESSFC_SALES_ENABLED !== "false";
}
export function embedUrl(id: number) {
  const panel = process.env.GUESSFC_EMBED_ID;
  if (!panel || !/^emb_[a-zA-Z0-9_-]+$/.test(panel)) return null;
  return "https://guessfc.app/api/partner/v1/esports/embed/" + id + "?p=" + panel + "&theme=dark";
}

const base = "https://guessfc.app/api/partner/v1/esports/";
async function request(path: string) {
  if (!enabled()) throw new HttpError(503, "Unavailable", "offline");
  const res = await fetch(base + path, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { "x-api-key": process.env.GUESSFC_API_KEY! },
  });
  if (!res.ok) throw new HttpError(res.status === 404 ? 404 : 503, "Prediction unavailable", "unavailable");
  return res.json() as Promise<unknown>;
}

export function parseFixtures(raw: unknown) {
  const data = z.object({ ...scope, game, matches: z.array(z.unknown()) }).parse(raw);
  const known = new Set<number>();
  return data.matches
    .flatMap((row) => {
      const f = fixture.safeParse(row);
      if (!f.success || known.has(f.data.matchId)) return [];
      known.add(f.data.matchId);
      return [f.data];
    })
    .sort((a, b) => Date.parse(a.beginAt) - Date.parse(b.beginAt));
}

function sameMatch(m: Fixture, n: Fixture) {
  return (
    m.matchId === n.matchId &&
    Date.parse(m.beginAt) === Date.parse(n.beginAt) &&
    m.teams.every((t, i) => t.id === n.teams[i].id)
  );
}

export function validateForecast(raw: unknown, m: Fixture, now: Date) {
  const f = fixture.parse(raw);
  const d = response.parse(raw);
  const { teamA, teamB, draw } = d.probabilities;
  if (
    !sameMatch(m, f) ||
    Date.parse(f.beginAt) <= +now ||
    draw !== 0 ||
    teamA + teamB !== 100 ||
    (d.mapChance && d.mapChance.teamA + d.mapChance.teamB !== 100)
  )
    throw new Error("Unusable prediction");
  return {
    matchId: m.matchId,
    teamIds: m.teams.map((t) => Number(t.id.slice(1))),
    names: m.teams.map((t) => t.name),
    beginAt: m.beginAt,
    generatedAt: now.toISOString(),
    firstTeamWinProbability: teamA / 100,
    perMap: d.mapChance?.teamA ?? null,
    predictedScore: d.predictedScore ?? null,
    scorelines: d.scorelines ?? [],
    factors: d.keyFactors ?? [],
    confidence: d.confidence ?? null,
    confidenceScore: d.confidenceScore ?? null,
    // The comparison has to follow the same team order as the stored prediction.
    sides: d.insights?.sides?.every((s,i) => s.name === f.teams[i].name) ? d.insights.sides : null,
    headToHead: d.insights?.headToHead ?? null,
    commonOpponents: d.insights?.commonOpponents.slice(0, 5) ?? [],
    paths: d.insights?.paths ?? [],
    chances: /^Bo[3579]$/i.test(f.format ?? "") ? d.insights?.chances ?? null : null,
    disclaimer: d.disclaimer,
  };
}

// A small, process-local cache shared by the 22 editions. No user data ever leaves CS2Police.
let list: { until: number; value: Promise<Fixture[]> } | undefined;
const cache = new Map<
  number,
  { fixture: Fixture; until: number; value: Promise<Forecast | null>; ready?: boolean }
>();
export async function schedule() {
  if (!enabled()) return [];
  const now = Date.now();
  if (!list || list.until <= now) {
    for (const [id, entry] of cache) if (entry.until <= now) cache.delete(id);
    list = {
      until: now + 5 * 60_000,
      value: request("fixtures?game=cs2")
        .then(parseFixtures)
        .catch(() => []),
    };
  }
  return (await list.value).filter(
    (m) => Date.parse(m.beginAt) > Date.now() && Date.parse(m.beginAt) <= Date.now() + 21 * 86400_000,
  );
}

export function hasDetails(d: Forecast) {
  return d.perMap !== null && (d.scorelines.length > 0 || d.factors.length > 0);
}

function lookup(m: Fixture) {
  const existing = cache.get(m.matchId);
  if (existing && existing.until > Date.now() && sameMatch(existing.fixture, m)) return existing.value;
  const entry = {
    fixture: m,
    until: Date.now() + 15 * 60_000,
    ready: undefined as boolean | undefined,
    value: request("predictions/" + m.matchId)
      .then((raw) => validateForecast(raw, m, new Date()))
      .catch(() => null),
  };
  cache.set(m.matchId, entry);
  void entry.value.then((v) => {
    entry.ready = !!v;
    if (!v) entry.until = Date.now() + 10 * 60_000;
  });
  return entry.value;
}

// Limit background checks to 60 upcoming matches per refresh and 3 concurrent requests.
// No probabilities are included in the public schedule.
let warming = false;
export function warm(matches: Fixture[]) {
  if (warming || !matches.length) return;
  warming = true;
  const todo = matches.slice(0, 60);
  async function run() {
    for (let m = todo.shift(); m; m = todo.shift()) await lookup(m);
  }
  void Promise.all([run(), run(), run()]).finally(() => {
    warming = false;
  });
}
export function ready(m: Fixture) {
  const entry = cache.get(m.matchId);
  return entry && entry.until > Date.now() && sameMatch(entry.fixture, m) ? entry.ready : undefined;
}
export async function canSell(matches: Fixture[]) {
  if (!salesEnabled()) return false;
  if (!matches.some((m) => ready(m) !== undefined)) {
    await Promise.all(matches.slice(0, 6).map(lookup));
    warm(matches);
  }
  const checked = matches.filter((m) => ready(m));
  const picks = await Promise.all(checked.map(lookup));
  return picks.filter((p) => p && hasDetails(p)).length >= 2;
}

export async function fetchForecast(id: number, premium: boolean) {
  const m = (await schedule()).find((m) => m.matchId === id);
  if (!m) throw new HttpError(409, "Unknown match", "unavailable");
  const d = await lookup(m);
  if (!d || Date.parse(d.beginAt) <= Date.now() || (premium && !hasDetails(d)))
    throw new HttpError(409, "Prediction unavailable", "unavailable");
  return premium ? d : { ...d, perMap: null, scorelines: [], factors: [], chances: null, paths: [] };
}
