import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf, moderateCase } from "@/lib/admin/safety";

const S = z.object({ action: z.enum(["archive", "unarchive", "remove", "restore"]), reason: z.string().max(500) });

/** Single-case moderation: archive / unarchive / remove abusive content / restore (metadata only). Audited with before/after. */
export const POST = adminRoute<{ id: string }>("cases.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const c = await moderateCase(ctx.params.id, b.action, actorOf(ctx), b.reason);
  return json({ ok: true, status: c.status, removedAt: c.removedAt });
});
