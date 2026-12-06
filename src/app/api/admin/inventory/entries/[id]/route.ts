import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { setEntryHidden } from "@/lib/inventory";

const S = z.object({ hidden: z.boolean(), reason: z.string().max(500) });

/** Hide or unhide one leaderboard entry. Reason required; written to the audit log. */
export const PATCH = adminRoute<{ id: string }>("tools.manage", async ({ auth, params, req, log }) => {
  const b = await body(req, S);
  const r = await setEntryHidden(actorOf(auth, log), params.id, b.hidden, b.reason);
  revalidatePath("/inventory-leaderboard", "layout");
  return json(r);
});
