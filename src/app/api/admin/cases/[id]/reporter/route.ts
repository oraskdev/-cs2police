import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf, addReporterRiskFlag, setReporterRestriction, RISK_FLAGS } from "@/lib/admin/safety";

const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("restrict"), reason: z.string().max(500) }),
  z.object({ action: z.literal("unrestrict"), reason: z.string().max(500) }),
  z.object({ action: z.literal("flag"), flag: z.enum(RISK_FLAGS), reason: z.string().max(500) }),
]);

/** Actions on the reporter of one case: disable / re-enable report preparation, add a risk flag. */
export const POST = adminRoute<{ id: string }>("cases.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  if (b.action === "flag") await addReporterRiskFlag(ctx.params.id, b.flag, actorOf(ctx), b.reason);
  else await setReporterRestriction(ctx.params.id, b.action === "restrict", actorOf(ctx), b.reason);
  return json({ ok: true });
});
