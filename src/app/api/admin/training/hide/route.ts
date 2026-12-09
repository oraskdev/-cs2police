import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { clientIp, requirePermission } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import { hideResult } from "@/lib/training/server";

const S = z.object({ resultId: z.string().min(1).max(64), reason: z.string().trim().min(3).max(300) }).strict();

/** Staff: hide a training result from the public leaderboards. Audited. */
export const POST = route(async (req) => {
  const { user } = await requirePermission("users.moderate");
  const b = await body(req, S);
  await hideResult(user, b.resultId, b.reason, ipHash(await clientIp()));
  return json({ ok: true });
});
