import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, editSocialDraft, reviewSocialDraft } from "@/lib/admin/content";

/** Edit the draft text. Editing an approved draft returns it to DRAFT so the approved text is always the final text. */
export const PATCH = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, z.object({ body: z.string().max(5000) }));
  const d = await editSocialDraft(params.id, b.body, actorOf(auth, log));
  return json({ id: d.id, status: d.status });
});

/** Approve / reject / reopen. Approval only marks the draft APPROVED — nothing is ever posted from here. */
export const POST = adminRoute<{ id: string }>("content.publish", async ({ auth, params, req, log }) => {
  const b = await body(req, z.object({ action: z.enum(["approve", "reject", "reopen"]) }));
  const d = await reviewSocialDraft(params.id, b.action, actorOf(auth, log));
  return json({ id: d.id, status: d.status });
});
