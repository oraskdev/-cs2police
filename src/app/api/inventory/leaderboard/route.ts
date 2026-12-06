import { revalidatePath } from "next/cache";
import { fail, json, route } from "@/lib/http";
import { HttpError, getAuth, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { flag } from "@/lib/settings";
import { isSteamId64 } from "@/lib/steam/ids";
import { leaderboardStatus, removeSelf, restoreSelf } from "@/lib/inventory";

function refreshPages() {
  try { revalidatePath("/inventory-leaderboard", "layout"); } catch { /* outside a request scope (tests) */ }
}

/** The signed-in user's own leaderboard status. */
export const GET = route(async () => {
  const auth = await getAuth();
  return json({ signedIn: !!auth, status: auth && isSteamId64(auth.user.steamId) ? await leaderboardStatus(auth.user.steamId) : null });
});

/** Re-enable: lifts the user's OWN exclusion and lists their account again if it qualifies. Takes no input. */
export const POST = route(async () => {
  if (!(await flag("flag.inventory_lookup"))) return fail(404, "Not found");
  const { user } = await requireUser();
  const rl = await rateLimit(`inv-board:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many leaderboard changes. Try again later.", "rate_limited");
  const status = await restoreSelf(user);
  refreshPages();
  return json({ status });
});

/** "Remove my account from the leaderboard": one click, immediate, and it stays removed. Works even while the tools are off. */
export const DELETE = route(async () => {
  const { user } = await requireUser();
  const status = await removeSelf(user);
  refreshPages();
  return json({ status });
});
