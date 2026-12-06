import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { excludeAccount, unexcludeAccount } from "@/lib/inventory";

const S = z.object({ steamId: z.string().trim().regex(/^\d{17}$/, "must be a 17-digit SteamID64"), reason: z.string().max(500) });

/** Exclude an account: never listed, never crawled, never re-added. Reason required; audited. */
export const POST = adminRoute("tools.manage", async ({ auth, req, log }) => {
  const b = await body(req, S);
  const r = await excludeAccount(actorOf(auth, log), b.steamId, b.reason);
  revalidatePath("/inventory-leaderboard", "layout");
  return json(r, 201);
});

/** Lift a staff exclusion. An exclusion the owner set themselves can only be lifted by the owner. */
export const DELETE = adminRoute("tools.manage", async ({ auth, req, log }) => {
  const b = await body(req, S);
  return json(await unexcludeAccount(actorOf(auth, log), b.steamId, b.reason));
});
