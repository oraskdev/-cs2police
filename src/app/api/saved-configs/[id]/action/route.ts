import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { duplicateConfig, restoreVersion, setSharing } from "@/lib/config-vault";
import { rateLimit } from "@/lib/ratelimit";

const ACTION = z.discriminatedUnion("action", [
  z.object({ action: z.literal("duplicate") }).strict(),
  z.object({ action: z.literal("restore"), version: z.number().int().min(1) }).strict(),
  z.object({ action: z.literal("share") }).strict(),
  z.object({ action: z.literal("unshare") }).strict(),
]);

export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`saved-config:${user.id}`, 60, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Try again later.", "rate_limited");
  const a = await body(req, ACTION);
  if (a.action === "duplicate") return json({ config: await duplicateConfig(user.id, id) }, 201);
  if (a.action === "restore") return json({ config: await restoreVersion(user.id, id, a.version) });
  return json({ config: await setSharing(user.id, id, a.action === "share") });
});
