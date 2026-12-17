import { db } from "@/lib/db";
import { toView } from "@/lib/esports/data";
import { ready, schedule, type Fixture, type Forecast } from "./guessfc";

function logo(url?: string | null) {
  return url && /^https:\/\/cdn-api\.pandascore\.co\/images\/team\//.test(url) ? url : null;
}

export async function fixtures(matches?: Fixture[]) {
  const now = new Date();
  const next = await db.esportsMatch.findMany({
    where: { status: "not_started", scheduledAt: { gt: now, lte: new Date(+now + 21 * 86400_000) } },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
    take: 150,
  });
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
        select: { teamIds: true, winnerId: true },
        orderBy: { endAt: "desc" },
      })
    : [];
  return games.map((m) => ({
    ...m,
    teams: m.teams.map((t) => ({
      ...t,
      form: recent
        .filter((r) => r.teamIds.includes(t.id))
        .slice(0, 5)
        .map((r) => r.winnerId === t.id),
    })),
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
