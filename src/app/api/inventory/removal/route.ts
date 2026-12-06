import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { env } from "@/lib/env";
import { getAuth } from "@/lib/session";
import { parseSteamInput } from "@/lib/steam/ids";
import { resolveVanity } from "@/lib/steam/api";
import { requestRemoval } from "@/lib/inventory";

const S = z.object({ input: z.string().min(1).max(200), note: z.string().max(1000).optional() });

/** Anyone can ask for an account to be taken off the leaderboard. Creates a support ticket for staff. */
export const POST = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`inv-removal:${ipHash(ip)}`, 5, 3600);
  if (!rl.ok) return fail(429, "Too many requests from this connection. Please try again later.", "rate_limited");
  const b = await body(req, S);
  const p = parseSteamInput(b.input);
  let steamId: string | null = null;
  if (p.kind === "invalid") return fail(400, p.reason);
  if (p.kind === "vanity") {
    if (!env.steamApiKey) return fail(400, "Custom URLs cannot be resolved right now. Enter the SteamID64 instead.");
    try { steamId = await resolveVanity(p.vanity); } catch { return fail(503, "Steam did not respond. Enter the SteamID64 instead."); }
    if (!steamId) return fail(404, "No Steam profile uses that custom URL.");
  } else steamId = p.steamId64;
  const auth = await getAuth();
  const r = await requestRemoval(steamId, b.note ?? "", auth?.user.id);
  return json({ ok: true, steamId, ...r }, 201);
});
