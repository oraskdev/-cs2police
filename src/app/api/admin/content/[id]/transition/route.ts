import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { can } from "@/lib/rbac";
import { TRANSITIONS, actorOf, transitionContent } from "@/lib/admin/content";

const S = z.object({ action: z.enum(TRANSITIONS), aiVerified: z.boolean().optional(), reason: z.string().trim().max(500).optional() });

/** Workflow transition. Publish/unpublish additionally require `content.publish` (checked server-side here). */
export const POST = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, S);
  const item = await transitionContent(params.id, b.action, actorOf(auth, log), { aiVerified: b.aiVerified === true, canPublish: can(auth.user.role, "content.publish"), reason: b.reason || undefined });
  return json({ id: item.id, status: item.status, publishedAt: item.publishedAt });
});
