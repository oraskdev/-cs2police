import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { addSeeds } from "@/lib/inventory";

const S = z.object({ steamIds: z.string().min(1).max(20_000), reason: z.string().max(500).optional() });

/** Add discovery seed accounts (validated SteamID64s). Audited. */
export const POST = adminRoute("tools.manage", async ({ auth, req, log }) => {
  const b = await body(req, S);
  return json(await addSeeds(actorOf(auth, log), b.steamIds), 201);
});
