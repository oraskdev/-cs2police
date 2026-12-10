import { db } from "./db";
import { hasBonusTag } from "./giveaway";
import { toCsv } from "./http";
import { rateLimit } from "./ratelimit";
import { HttpError } from "./session";
import { fetchSummaries } from "./steam/api";

export const SUPPORTER_TAG = "CS2Police.com";

const practiceConfig = [
  "// CS2Police private practice preset. Load a local Practice map before running this file.",
  "// Copy this file to game/csgo/cfg and enter: exec cs2police-practice",
  "// Starts a fresh practice round. Leave the local match when finished.",
  "mp_freezetime 0", "mp_roundtime_defuse 60", "mp_roundtime 60",
  "mp_buy_anywhere 1", "mp_buytime 3600", "mp_maxmoney 16000", "mp_startmoney 16000",
  "mp_warmup_end", "mp_restartgame 1", 'echo "CS2Police practice is ready"',
].join("\n") + "\n";

export async function claimSupporterPerks(user: { id: string; steamId: string | null }, now = new Date()) {
  if (!user.steamId) throw new HttpError(403, "Sign in with a Steam-linked account to verify your display name.", "steam_required");
  const limit = await rateLimit("supporter:" + user.id, 6, 600);
  if (!limit.ok) throw new HttpError(429, "You have checked six times in ten minutes. Try again in ten minutes.", "rate_limited");
  const profiles = await fetchSummaries([user.steamId]).catch(() => null);
  const profile = profiles?.find((p) => p.steamId === user.steamId);
  if (!profile) throw new HttpError(503, "Steam could not confirm your current name. Try again shortly.", "steam_unavailable");
  if (!hasBonusTag(profile.personaName, SUPPORTER_TAG)) throw new HttpError(403, "Your Steam name does not include CS2Police.com yet. Save your name on Steam, wait a minute, then check again.", "tag_missing");

  const since = new Date(now);
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 29);
  const rows = await db.trainingResult.findMany({
    where: { userId: user.id, createdAt: { gte: since, lte: now } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { createdAt: true, kind: true, score: true, durationMs: true },
  });
  return {
    practiceConfig,
    trainingCsv: toCsv(rows.map((r) => ({ played_at_utc: r.createdAt, drill: r.kind, score: r.score, duration_seconds: r.durationMs / 1000 })), ["played_at_utc", "drill", "score", "duration_seconds"]),
    sessions: rows.length,
    from: since.toISOString().slice(0, 10), through: now.toISOString().slice(0, 10),
  };
}
