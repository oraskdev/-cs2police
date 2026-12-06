import { z } from "zod";
import { adminRoute, requireReason } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { adminRevokeApiKey } from "@/lib/apikeys";

/** Revoke a developer API key. Reason required, audited (display prefix only; the key is never known to us). */
export const PATCH = adminRoute<{ id: string }>("tools.manage", async ({ params, req, log }) => {
  const b = await body(req, z.object({ reason: z.string().max(500).optional() }));
  const reason = requireReason(b.reason);
  const r = await adminRevokeApiKey(params.id, reason);
  await log({ action: "apikey.revoke", subjectType: "ApiKey", subjectId: params.id, before: r.before, after: r.after, reason });
  return json({ ok: true });
});
