import { z } from "zod";
import { revalidatePath } from "next/cache";
import { body, fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { flag, getSetting } from "@/lib/settings";
import { inventoryAccount } from "@/tools/inventory/input";
import { lookup } from "@/lib/lookup";
import { getAuth } from "@/lib/session";
import { leaderboardStatus, recordLookup, valueHistory, valueInventory } from "@/lib/inventory";

const S = z.object({ input: z.string().min(1).max(200) });

/** Values one public CS2 inventory. Shared by the inventory value and inventory lookup tools. */
export const POST = route(async (req) => {
  if (!(await flag("flag.inventory_lookup"))) return fail(404, "Not found");
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const perMin = await getSetting("limit.lookups_per_minute");
  const rl = await rateLimit(`inventory:${ipHash(ip)}`, perMin, 60);
  if (!rl.ok) return fail(429, "Too many lookups. Please wait a minute and try again.", "rate_limited");
  const b = await body(req, S);
  const r = await lookup(inventoryAccount(b.input), { allowBareVanity: true });
  if (!r.ok) return fail(r.status, r.error);
  const inventory = await valueInventory(r.steamId);
  const s = r.profile.summary;
  const auth = await getAuth();
  const self = !!auth && auth.user.steamId === r.steamId;
  // A public profile with a public, valued inventory joins the board (unless excluded); one that went private leaves it.
  const outcome = await recordLookup(r.steamId, r.profile.unavailable ? null : s, inventory, self && auth ? { userId: auth.user.id } : {});
  if (outcome === "listed" || outcome === "not_public" || outcome === "below_minimum") { try { revalidatePath("/inventory-leaderboard", "layout"); } catch { /* outside a request scope */ } }
  return json({
    steamId: r.steamId,
    profile: s ? { personaName: s.personaName, avatar: s.avatar, profileUrl: s.profileUrl } : null,
    inventory,
    viewer: { signedIn: !!auth, self, leaderboard: self ? await leaderboardStatus(r.steamId) : null },
    // Value history: automatic valuations are public data; the owner's own imports are shown only to the owner.
    history: inventory.ok ? await valueHistory(r.steamId, { includeImports: self }) : [],
  });
});
