import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { ABUSE_STATUSES, actorOf, resolveAbuse } from "@/lib/admin/safety";

const S = z.object({ status: z.enum(ABUSE_STATUSES), resolution: z.string().max(2000).optional(), reason: z.string().max(500).optional() });

/** Resolve / dismiss (resolution note required) or reopen (reason required) one abuse report. */
export const POST = adminRoute<{ id: string }>("cases.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const r = await resolveAbuse(ctx.params.id, actorOf(ctx), { status: b.status, resolution: b.resolution ?? b.reason });
  return json({ ok: true, status: r.status });
});
