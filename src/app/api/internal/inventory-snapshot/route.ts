import { createHash, timingSafeEqual } from "node:crypto";
import { fail, json, route } from "@/lib/http";
import { IMPORT_MAX_BYTES, parseImport, savePublicInventory } from "@/lib/inventory";
import { priceStatus } from "@/lib/prices";
import { flag } from "@/lib/settings";
import { isSteamId64 } from "@/lib/steam/ids";

const digest = (s: string) => createHash("sha256").update(s).digest();

// Only the operator's fixed-origin Steam reader may populate the trusted cache.
// Browser imports have a separate, unprivileged route and never update this snapshot.
export const POST = route(async (req) => {
  const key = process.env.INVENTORY_SNAPSHOT_KEY;
  if (!key || key.length < 32 || !timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${key}`))) return fail(404, "Not found");
  if (!(await flag("flag.inventory_lookup"))) return fail(404, "Not found");
  const steamId = req.headers.get("x-steamid") ?? "";
  const checkedAt = Date.parse(req.headers.get("x-checked-at") ?? "");
  if (!isSteamId64(steamId) || !Number.isFinite(checkedAt) || checkedAt > Date.now() + 5000 || checkedAt < Date.now() - 300_000) return fail(400, "Invalid inventory timestamp or account");
  const bytes = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > IMPORT_MAX_BYTES) return fail(413, "Invalid inventory size");
  const raw = await req.text();
  if (Buffer.byteLength(raw) !== bytes) return fail(400, "Incomplete body");
  const inv = parseImport(raw);
  if (!inv.ok || inv.more || !inv.assets.length || (inv.ownerSteamId && inv.ownerSteamId !== steamId)) return fail(400, "A complete public inventory is required");
  const prices = await priceStatus();
  if (!prices.asOf) return fail(503, "Prices unavailable");
  const saved = await savePublicInventory(steamId, { ok: true, source: "community", assets: inv.assets, descriptions: inv.descriptions, truncated: false }, prices.asOf, new Date(checkedAt));
  return json({ itemCount: saved.itemCount, pricedCount: saved.pricedCount, totalUsdCents: saved.totalUsdCents });
}, { csrf: false });
