import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { importConfig } from "@/lib/config-vault";
import { rateLimit } from "@/lib/ratelimit";

/** POST { name, text } stores a pasted or uploaded .cfg as text. The text is never executed. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`saved-config:${user.id}`, 60, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many saves. Try again later.", "rate_limited");
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > 10 * 1024) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json({ config: await importConfig(user.id, parsed) }, 201);
});
