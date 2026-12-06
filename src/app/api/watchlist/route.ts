import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { addWatch } from "@/lib/watchlist";
import { lookup } from "@/lib/lookup";
import { HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";

export const GET = route(async () => {
  const { user } = await requireUser();
  const items = await db.watchlistItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const obs = await db.banObservation.findMany({ where: { steamId: { in: items.map((i) => i.targetSteamId) }, changes: { not: undefined } }, orderBy: { observedAt: "desc" }, take: 100 });
  return json({
    items: items.map((i) => ({ id: i.id, steamId: i.targetSteamId, name: i.targetName, notify: i.notify, source: i.source, bans: i.lastBans, lastCheckedAt: i.lastCheckedAt, expiresAt: i.expiresAt, createdAt: i.createdAt })),
    // Only changes observed after the user started watching are shown to them.
    changes: obs.filter((o) => { const it = items.find((i) => i.targetSteamId === o.steamId); return it && o.observedAt >= it.createdAt && o.changes; }).map((o) => ({ steamId: o.steamId, observedAt: o.observedAt, changes: o.changes })),
  });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`watch:${user.id}`, 30, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many watchlist changes. Try again later.", "rate_limited");
  const b = await body(req, z.object({ input: z.string().min(1).max(200) }));
  const r = await lookup(b.input, { allowBareVanity: false });
  if (!r.ok) throw new HttpError(r.status, r.error);
  const item = await addWatch(user, r.steamId);
  return json({ id: item.id, steamId: item.targetSteamId, name: item.targetName }, 201);
});
