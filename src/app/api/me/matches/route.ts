import { body, json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { db } from "@/lib/db";
import { MATCH_INPUT, aggregate, byMap, insights, matchStats, resultOf } from "@/lib/match-review";

const MAX_MATCHES = 500;

/** The signed-in player's own recorded matches with computed statistics. Private: only ever the caller's rows. */
export const GET = route(async () => {
  const { user } = await requireUser();
  const rows = await db.matchRecord.findMany({ where: { userId: user.id }, orderBy: { playedAt: "desc" }, take: MAX_MATCHES });
  return json({
    matches: rows.map((m) => ({ id: m.id, playedAt: m.playedAt.toISOString(), map: m.map, mode: m.mode, source: m.source, roundsWon: m.roundsWon, roundsLost: m.roundsLost, kills: m.kills, deaths: m.deaths, assists: m.assists, damage: m.damage, kastRounds: m.kastRounds, headshots: m.headshots, mistakes: m.mistakes, notes: m.notes, stats: matchStats(m) })),
    total: aggregate(rows), byMap: byMap(rows), insights: insights(rows),
  });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`matches:${user.id}`, 60, 86_400);
  if (!rl.ok) throw new HttpError(429, "You've added a lot of matches today. Please try again tomorrow.", "rate_limited");
  const b = await body(req, MATCH_INPUT);
  if ((await db.matchRecord.count({ where: { userId: user.id } })) >= MAX_MATCHES) throw new HttpError(400, `You can keep up to ${MAX_MATCHES} matches. Delete older ones to add more.`, "limit");
  const m = await db.matchRecord.create({
    data: { userId: user.id, playedAt: new Date(b.playedAt), map: b.map, mode: b.mode, result: resultOf(b.roundsWon, b.roundsLost), roundsWon: b.roundsWon, roundsLost: b.roundsLost, kills: b.kills, deaths: b.deaths, assists: b.assists, damage: b.damage ?? null, kastRounds: b.kastRounds ?? null, headshots: b.headshots ?? null, mistakes: b.mistakes, notes: b.notes || null },
  });
  return json({ id: m.id, stats: matchStats(m) }, 201);
});

/** Delete all of the caller's matches. */
export const DELETE = route(async () => {
  const { user } = await requireUser();
  const r = await db.matchRecord.deleteMany({ where: { userId: user.id } });
  return json({ deleted: r.count });
});
