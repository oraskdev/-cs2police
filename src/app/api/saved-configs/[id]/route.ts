import { z } from "zod";
import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { deleteSavedConfig } from "@/lib/account";
import { compareVersions, compatibility, getConfig, getVersion, updateConfig } from "@/lib/config-vault";
import { rateLimit } from "@/lib/ratelimit";

const VERSION = z.coerce.number().int().min(1).max(1_000_000);

/**
 * GET /api/saved-configs/<id>                 → config, version list and compatibility review
 * GET /api/saved-configs/<id>?version=N       → one version's text
 * GET /api/saved-configs/<id>?a=N&b=M         → comparison of two versions
 * GET /api/saved-configs/<id>?download=1      → the current text as a .cfg download
 */
export const GET = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const q = req.nextUrl.searchParams;
  if (q.has("a") || q.has("b")) {
    const a = VERSION.safeParse(q.get("a")), b = VERSION.safeParse(q.get("b"));
    if (!a.success || !b.success) throw new HttpError(400, "a and b must be version numbers.", "validation");
    return json({ diff: await compareVersions(user.id, id, a.data, b.data) });
  }
  if (q.has("version")) {
    const v = VERSION.safeParse(q.get("version"));
    if (!v.success) throw new HttpError(400, "version must be a number.", "validation");
    return json({ version: await getVersion(user.id, id, v.data) });
  }
  const config = await getConfig(user.id, id);
  if (q.get("download") === "1") {
    const file = (config.name.replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "") || "config") + (config.textual ? ".cfg" : ".json");
    return new Response(config.text, {
      headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
    });
  }
  return json({ config, compat: config.textual ? compatibility(config.text) : null });
});

/** PATCH { name?, text? } saves a new version (the previous one stays in history). */
export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`saved-config:${user.id}`, 60, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many saves. Try again later.", "rate_limited");
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > 10 * 1024) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json({ config: await updateConfig(user.id, id, parsed) });
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteSavedConfig(user.id, id); // 404 unless the row belongs to this user
  return json({ ok: true });
});
