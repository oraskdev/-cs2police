import type { User } from "@prisma/client";
import { db } from "./db";
import { flag, getSetting } from "./settings";
import { HttpError } from "./session";
import { getProfile, type SteamBans } from "./steam/api";
import { isSteamId64 } from "./steam/ids";

export function banFingerprint(b: SteamBans | null | undefined) {
  if (!b) return null;
  return { vac: b.numberOfVacBans, game: b.numberOfGameBans, community: b.communityBanned, economy: b.economyBan };
}

export function diffBans(prev: ReturnType<typeof banFingerprint>, next: ReturnType<typeof banFingerprint>): Record<string, { from: unknown; to: unknown }> | null {
  if (!prev || !next) return null;
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of ["vac", "game", "community", "economy"] as const) if (prev[k] !== next[k]) out[k] = { from: prev[k], to: next[k] };
  return Object.keys(out).length ? out : null;
}

export async function addWatch(user: User, steamId: string, opts: { source?: string; expiresAt?: Date; notify?: boolean } = {}) {
  if (!(await flag("flag.watchlist"))) throw new HttpError(503, "Ban monitoring is temporarily disabled.", "watchlist_disabled");
  if (!isSteamId64(steamId)) throw new HttpError(400, "Invalid SteamID.", "validation");
  const existing = await db.watchlistItem.findUnique({ where: { userId_targetSteamId: { userId: user.id, targetSteamId: steamId } } });
  if (existing) {
    if (opts.source === "enhanced") return db.watchlistItem.update({ where: { id: existing.id }, data: { source: "enhanced", expiresAt: opts.expiresAt ?? existing.expiresAt } });
    return existing;
  }
  if (opts.source !== "enhanced") {
    const max = await getSetting("limit.watchlist_max");
    const n = await db.watchlistItem.count({ where: { userId: user.id, source: "free" } });
    if (n >= max) throw new HttpError(409, `Your watchlist is full (${max} accounts). Remove one to add another.`, "watchlist_full");
  }
  const p = await getProfile(steamId);
  if (p.unavailable && p.unavailable !== "not_found") throw new HttpError(503, "Steam is unavailable right now, so the account could not be added. Try again shortly.", "steam_unavailable");
  if (!p.summary) throw new HttpError(404, "Steam has no profile with that ID.", "not_found");
  return db.watchlistItem.create({
    data: { userId: user.id, targetSteamId: steamId, targetName: p.summary.personaName, source: opts.source ?? "free", notify: opts.notify ?? false, lastBans: banFingerprint(p.bans) as never, lastCheckedAt: new Date(), expiresAt: opts.expiresAt },
  });
}
