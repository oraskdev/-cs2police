import { fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { flag } from "@/lib/settings";
import { getAuth } from "@/lib/session";
import { IMPORT_MAX_BYTES, importInventory } from "@/lib/inventory";

/**
 * Manual inventory import: the visitor opens their own public inventory JSON on steamcommunity.com in their own
 * browser and pastes or uploads it here. We parse it with the same parser as the automatic path and value it with
 * our cached prices. No request to Steam is made. Saved only for the signed-in owner (see importInventory).
 */
export const POST = route(async (req) => {
  if (!(await flag("flag.inventory_lookup"))) return fail(404, "Not found");
  const auth = await getAuth();
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(auth ? `inv-import:u:${auth.user.id}` : `inv-import:${ipHash(ip)}`, 20, 3600);
  if (!rl.ok) return fail(429, "Too many imports. Please wait a while and try again.", "rate_limited");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > IMPORT_MAX_BYTES + 1024) return fail(413, `That file is too large (limit ${Math.round(IMPORT_MAX_BYTES / 1024 / 1024)} MB).`, "too_large");
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > IMPORT_MAX_BYTES) return fail(413, `That file is too large (limit ${Math.round(IMPORT_MAX_BYTES / 1024 / 1024)} MB).`, "too_large");
  const r = await importInventory(raw, auth ? { id: auth.user.id, steamId: auth.user.steamId } : null, req.headers.get("x-inventory-account"));
  if (!r.ok) return fail(r.status, r.error, "import_failed");
  return json({ inventory: r.valuation, saved: r.saved, reason: r.reason, history: r.history, viewer: { signedIn: !!auth, steamId: auth?.user.steamId ?? null } });
});
