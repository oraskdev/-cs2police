import { db } from "@/lib/db";
import { previewWindow, toView } from "@/lib/esports/data";
import { ready, schedule, type Fixture, type Forecast } from "./guessfc";

function logo(url?: string | null) {
  return url && /^https:\/\/cdn-api\.pandascore\.co\/images\/team\//.test(url) ? url : null;
}

export async function fixtures(matches?: Fixture[]) {
  const now = new Date();
  const next = await db.esportsMatch.findMany(previewWindow(now));
  const upcoming = matches ?? (await schedule());
  const covered = new Set(upcoming.map((m) => m.matchId));
  const others = next.filter(
    (m) => !covered.has(m.id) && m.teamIds.length === 2 && toView(m).opponents.length === 2,
  );
  const games = [
    ...upcoming.map((m) => ({
      id: m.matchId,
      date: m.beginAt,
      event: m.competition,
      format: m.format,
      provider: true,
      available: ready(m),
      teams: m.teams.map((t) => ({ id: Number(t.id.slice(1)), name: t.name, image: logo(t.image) })),
    })),
    ...others.map((m) => {
      const v = toView(m);
      return {
        id: m.id,
        date: m.scheduledAt!.toISOString(),
        event: [m.leagueName, m.serieName, m.tournamentName].filter(Boolean).join(" · "),
        format: v.bestOf ? "Bo" + v.bestOf : null,
        provider: false,
        available: false,
        teams: v.opponents.map((t) => ({ id: t.id, name: t.name, image: logo(t.imageUrl) })),
      };
    }),
  ];
  const ids = [...new Set(games.flatMap((m) => m.teams.map((t) => t.id)))];
  const recent = ids.length
    ? await db.esportsMatch.findMany({
        where: {
          status: "finished",
          teamIds: { hasSome: ids },
          forfeit: false,
          draw: false,
          winnerId: { not: null },
          endAt: { lte: now, gte: new Date(+now - 30 * 86400_000) },
        },
        select: { teamIds: true, winnerId: true, opponents: true, results: true, endAt: true },
        orderBy: { endAt: "desc" },
      })
    : [];
  // One shared query for the entire slate. Keep both scores in the perspective
  // of the team being displayed, even when PandaScore reverses its team order.
  const byTeam = new Map<number, { win: boolean; opponent: string; at: string; score: string | null }[]>();
  for (const row of recent) {
    if (!row.endAt || !row.winnerId || !row.teamIds.includes(row.winnerId) || row.teamIds.length !== 2) continue;
    const teams = Array.isArray(row.opponents) ? row.opponents : [];
    const scores = Array.isArray(row.results) ? row.results : [];
    const points = (id: number) => {
      const entry = scores.find(r => r && typeof r === "object" && !Array.isArray(r) && r.teamId === id);
      return entry && typeof entry === "object" && !Array.isArray(entry) && typeof entry.score === "number"
        ? entry.score : null;
    };
    for (const id of row.teamIds) {
      const list = byTeam.get(id) ?? [];
      if (list.length >= 5) continue;
      const other = row.teamIds.find(x => x !== id);
      if (!other) continue;
      const opponent = teams.find(t => t && typeof t === "object" && !Array.isArray(t) && t.id === other);
      const a = points(id), b = points(other);
      list.push({
        at: row.endAt.toISOString(), win: row.winnerId === id,
        opponent: opponent && typeof opponent === "object" && !Array.isArray(opponent) &&
          typeof opponent.name === "string" ? opponent.name : "—",
        score: a === null || b === null ? null : a + "–" + b,
      });
      byTeam.set(id, list);
    }
  }
  return games.map(m => ({
    ...m,
    teams: m.teams.map(t => {
      const series = byTeam.get(t.id) ?? [];
      return { ...t, series, form: series.map(r => r.win) };
    }),
  }));
}

export async function results(history: (Forecast & { openedAt: string; locale: string })[]) {
  const games = await db.esportsMatch.findMany({ where: { id: { in: history.map((h) => h.matchId) } } });
  return history.map((h) => {
    const g = games.find((g) => g.id === h.matchId);
    const decided =
      g &&
      g.status === "finished" &&
      !g.draw &&
      !g.forfeit &&
      g.winnerId &&
      h.teamIds.includes(g.winnerId) &&
      h.firstTeamWinProbability !== 0.5;
    return { ...h, correct: decided ? g.winnerId === h.teamIds[h.firstTeamWinProbability > 0.5 ? 0 : 1] : null };
  });
}
