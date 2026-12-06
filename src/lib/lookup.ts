import { parseSteamInput } from "./steam/ids";
import { getProfile, resolveVanity, SteamUnavailable, type ProfileResult } from "./steam/api";
import { withInsights } from "./steam/insights";
import { env } from "./env";

export type LookupOutcome =
  | { ok: true; steamId: string; resolvedFrom: "steamid" | "vanity"; profile: ProfileResult }
  | { ok: false; status: number; error: string };

/** Shared by the web API, Discord commands and the browser extension endpoint. */
export async function lookup(raw: string, opts: { allowBareVanity?: boolean; insights?: boolean } = {}): Promise<LookupOutcome> {
  const parsed = parseSteamInput(raw, opts);
  if (parsed.kind === "invalid") return { ok: false, status: 400, error: parsed.reason };
  let steamId: string;
  let resolvedFrom: "steamid" | "vanity" = "steamid";
  if (parsed.kind === "vanity") {
    if (!env.steamApiKey) return { ok: false, status: 503, error: "Custom URL lookups are unavailable right now because the Steam API is not configured. Use a SteamID64 instead." };
    try {
      const id = await resolveVanity(parsed.vanity);
      if (!id) return { ok: false, status: 404, error: `No Steam profile uses the custom URL “${parsed.vanity}”.` };
      steamId = id;
      resolvedFrom = "vanity";
    } catch (e) {
      return { ok: false, status: 503, error: e instanceof SteamUnavailable ? "Steam lookups are not configured." : "Steam did not respond. Nothing was looked up; please try again in a minute." };
    }
  } else {
    steamId = parsed.steamId64;
  }
  // Extra account data + Trust Score are only fetched for the player-check surfaces that display them.
  const profile = opts.insights ? await withInsights(await getProfile(steamId)) : await getProfile(steamId);
  return { ok: true, steamId, resolvedFrom, profile };
}
