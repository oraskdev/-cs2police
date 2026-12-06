import { z } from "zod";
import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { createSavedConfig, deleteSavedConfig, listSavedConfigs, SAVED_CONFIG_MAX_BYTES, SAVED_CONFIG_SCHEMA } from "@/lib/account";
import { rateLimit } from "@/lib/ratelimit";

export const GET = route(async (req) => {
  const { user } = await requireUser();
  const tool = req.nextUrl.searchParams.get("tool");
  const all = await listSavedConfigs(user.id);
  return json({ configs: tool ? all.filter((c) => c.tool === tool) : all });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`saved-config:${user.id}`, 60, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many saves. Try again later.", "rate_limited");
  // Read the raw text first so an oversized body is rejected before it is parsed.
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > SAVED_CONFIG_MAX_BYTES + 1024) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  const r = SAVED_CONFIG_SCHEMA.safeParse(parsed);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  return json({ config: await createSavedConfig(user.id, r.data) }, 201);
});

/** DELETE /api/saved-configs?id=… (also available as DELETE /api/saved-configs/<id>). */
export const DELETE = route(async (req) => {
  const { user } = await requireUser();
  const id = z.string().min(1).max(40).safeParse(req.nextUrl.searchParams.get("id"));
  if (!id.success) throw new HttpError(400, "id: is required", "validation");
  await deleteSavedConfig(user.id, id.data);
  return json({ ok: true });
});
