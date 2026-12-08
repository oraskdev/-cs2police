import { db } from "@/lib/db";
import { isBotUa } from "@/lib/analytics";
import { flag } from "@/lib/settings";
import { resolveVanity } from "./api";

export const TRACKED_LOOKUP_EVENT = "featured_profile_lookup";
export const SIMULATION_CLICK_EVENT = "report_simulation_click";
const VANITY = "ChutmarikaIL";

// Resolve through the existing Steam vanity cache; never infer identity from a display name.
export async function isTrackedProfile(steamId: string): Promise<boolean> {
  try { return (await resolveVanity(VANITY)) === steamId; } catch { return false; }
}

// Aggregate only: never save the searcher's IP, identifier, input or user ID for this counter.
export async function recordTrackedLookup(headers: Headers): Promise<void> {
  try {
    if (!(await flag("flag.analytics"))) return;
    if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1" || isBotUa(headers.get("user-agent") ?? "")) return;
    await db.event.create({ data: { name: TRACKED_LOOKUP_EVENT, tool: "steam-profile-checker" } });
  } catch { /* analytics must not break a lookup */ }
}
