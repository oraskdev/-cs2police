import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf, revealEvidence } from "@/lib/admin/safety";

const S = z.object({ reason: z.string().max(500) });

/** Explicit, audited evidence reveal (`case.evidence_view`). POST so it is CSRF-protected and never cached or prefetched. */
export const POST = adminRoute<{ id: string }>("cases.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  return json(await revealEvidence(ctx.params.id, actorOf(ctx), b.reason));
});
