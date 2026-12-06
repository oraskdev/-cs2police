import { json, route } from "@/lib/http";
import { publicGiveaway, type PublicGiveaway } from "@/lib/giveaway";

/**
 * Public giveaway state: info, the real entry count and (after the draw) winners' Steam name + avatar.
 * Never contains contact details. Memoised in-process for a few seconds so polling pages cannot load the database.
 */
let memo: { at: number; data: PublicGiveaway | null } | null = null;
const TTL_MS = 15_000;

export const GET = route(async () => {
  if (!memo || Date.now() - memo.at > TTL_MS) memo = { at: Date.now(), data: await publicGiveaway() };
  return json({ giveaway: memo.data }, 200, { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" });
});
