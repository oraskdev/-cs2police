/**
 * Recorded-shape PandaScore fixtures (synthetic values, test-only). Field names and nesting follow PandaScore's
 * documented REST objects for /csgo/matches/*, /csgo/tournaments/* and /csgo/teams, including fields we
 * deliberately drop (games, live, videogame, detailed_stats …) so the tests prove they are stripped.
 * Ids are in the 9_900_000+ range so they can never collide with real provider ids in a dev database.
 */

const day = 86400_000;
const iso = (offsetMs: number) => new Date(Date.UTC(2026, 11, 9, 18, 0, 0) + offsetMs).toISOString().replace(".000", "");

type TeamFixture = { id: number; name: string; acronym: string | null; slug: string; location: string | null; image_url: string | null; dark_mode_image_url: string | null; modified_at: string };
export const T1: TeamFixture = { id: 9900001, name: "Fixture Wolves", acronym: "FXW", slug: "fixture-wolves", location: "DE", image_url: "https://cdn.pandascore.co/images/team/image/9900001/fixture.png", dark_mode_image_url: null, modified_at: iso(-30 * day) };
export const T2: TeamFixture = { id: 9900002, name: "Fixture Ravens", acronym: "FXR", slug: "fixture-ravens", location: "SE", image_url: null, dark_mode_image_url: null, modified_at: iso(-30 * day) };
export const T3: TeamFixture = { id: 9900003, name: "Fixture Comets", acronym: null, slug: "fixture-comets", location: null, image_url: null, dark_mode_image_url: null, modified_at: iso(-30 * day) };

const videogame = { id: 3, name: "Counter-Strike", slug: "cs-go" };
const videogame_title = { id: 13, name: "Counter-Strike 2", slug: "cs-2", videogame_id: 3 };
const league = { id: 9904001, name: "Fixture League", slug: "cs-go-fixture-league", image_url: null, url: null, modified_at: iso(-60 * day) };
const serie = { id: 9905001, name: null, full_name: "Season 1 2026", slug: "cs-go-fixture-league-season-1-2026", season: "1", year: 2026, begin_at: iso(-5 * day), end_at: iso(10 * day), winner_id: null, winner_type: null, league_id: league.id, modified_at: iso(-2 * day) };
const tournamentLite = { id: 9906001, name: "Playoffs", slug: "cs-go-fixture-league-season-1-2026-playoffs", tier: "a", prizepool: "250000 United States Dollar", begin_at: iso(-2 * day), end_at: iso(5 * day), league_id: league.id, serie_id: serie.id, live_supported: false, has_bracket: true, region: "EU", country: null, type: "offline", winner_id: null, winner_type: null, detailed_stats: false, modified_at: iso(-1 * day) };

function match(id: number, status: string, at: string, opp: TeamFixture[], extra: Record<string, unknown> = {}) {
  return {
    id, name: `Playoffs: ${opp.map((o) => o.acronym ?? o.name).join(" vs ")}`, slug: `fixture-match-${id}`, status,
    scheduled_at: at, begin_at: status === "not_started" ? null : at, end_at: status === "finished" ? iso(1 * day) : null, original_scheduled_at: at,
    number_of_games: 3, match_type: "best_of", draw: false, forfeit: false, rescheduled: false, detailed_stats: false,
    winner_id: null, winner_type: "Team", winner: null, game_advantage: null,
    opponents: opp.map((o) => ({ type: "Team", opponent: o })),
    results: opp.map((o) => ({ team_id: o.id, score: 0 })),
    games: [{ id: id * 10, position: 1, status, length: null, finished: false, winner: { id: null, type: "Team" } }],
    live: { supported: false, url: null, opens_at: null },
    streams_list: [
      { embed_url: "https://player.twitch.tv/?channel=fixture_official", language: "en", main: true, official: true, raw_url: "https://www.twitch.tv/fixture_official" },
      { embed_url: null, language: "ru", main: false, official: false, raw_url: "https://www.twitch.tv/some_restream" },
    ],
    league, league_id: league.id, serie, serie_id: serie.id, tournament: tournamentLite, tournament_id: tournamentLite.id,
    videogame, videogame_title, videogame_version: null, modified_at: iso(-1 * 3600_000),
    ...extra,
  };
}

export const MATCH_UPCOMING = match(9907001, "not_started", iso(1 * day), [T1, T2]);
export const MATCH_RUNNING = match(9907002, "running", iso(-1 * 3600_000), [T2, T3], { results: [{ team_id: T2.id, score: 1 }, { team_id: T3.id, score: 0 }] });
export const MATCH_FINISHED = match(9907003, "finished", iso(-1 * day), [T1, T3], { winner_id: T1.id, winner: T1, results: [{ team_id: T1.id, score: 2 }, { team_id: T3.id, score: 1 }] });
/** TBD opponents: valid, but with no teams yet. */
export const MATCH_TBD = match(9907004, "not_started", iso(3 * day), [], { name: "Grand final: TBD vs TBD", opponents: [], results: [] });
/** Broken item: status outside the enum and no id. Must be dropped without discarding the others. */
export const MATCH_BROKEN = { name: "broken", status: "exploded" };

export const MATCHES_UPCOMING = [MATCH_UPCOMING, MATCH_TBD, MATCH_BROKEN];
export const MATCHES_RUNNING = [MATCH_RUNNING];
export const MATCHES_PAST = [MATCH_FINISHED];

export const TOURNAMENT_RUNNING = {
  ...tournamentLite, league, serie, videogame, videogame_title,
  teams: [T1, T2, T3],
  matches: [MATCH_UPCOMING, MATCH_RUNNING, MATCH_FINISHED].map(({ id, name, slug, status, scheduled_at, begin_at, end_at, number_of_games, winner_id }) => ({ id, name, slug, status, scheduled_at, begin_at, end_at, number_of_games, winner_id })),
  expected_roster: [{ team: T1, players: [] }],
};
/** Announced event with no teams or matches yet: stored, but must stay noindex. */
export const TOURNAMENT_THIN = {
  id: 9906002, name: "Closed Qualifier", slug: "cs-go-fixture-cup-2027-closed-qualifier", tier: "unranked", prizepool: null,
  begin_at: iso(40 * day), end_at: iso(42 * day), league_id: 9904002, serie_id: 9905002, live_supported: false, has_bracket: false, region: null, country: null, type: "online",
  winner_id: null, winner_type: null, detailed_stats: false, modified_at: iso(-3 * day),
  league: { id: 9904002, name: "Fixture Cup", slug: "cs-go-fixture-cup", image_url: null, url: null, modified_at: iso(-3 * day) },
  serie: { id: 9905002, name: null, full_name: "2027", slug: "cs-go-fixture-cup-2027", season: null, year: 2027, begin_at: null, end_at: null, winner_id: null, winner_type: null, league_id: 9904002, modified_at: iso(-3 * day) },
  videogame, videogame_title, teams: [], matches: [], expected_roster: [],
};

export const TOURNAMENTS_RUNNING = [TOURNAMENT_RUNNING];
export const TOURNAMENTS_UPCOMING = [TOURNAMENT_THIN];
export const TOURNAMENTS_PAST: unknown[] = [];

const player = (id: number, name: string, nat: string, extra: Record<string, unknown> = {}) => ({
  id, name, first_name: "Fixture", last_name: `Player${id % 100}`, slug: name.toLowerCase(), nationality: nat, role: null, age: 24, birthday: "2002-01-01", active: true,
  image_url: null, modified_at: iso(-10 * day), current_team: null, current_videogame: videogame, ...extra,
});

export const TEAMS_BY_ID = [
  { ...T1, current_videogame: videogame, players: [player(9908001, "fxalpha", "DE"), player(9908002, "fxbravo", "DE"), player(9908003, "fxformer", "PL", { active: false })] },
  { ...T2, current_videogame: videogame, players: [player(9908011, "fxcharlie", "SE")] },
  // Provider sent no roster: a stored roster must not be blanked.
  { ...T3, current_videogame: videogame, players: [] },
];
