import { convert } from "html-to-text";
import { validInspect, type AssetDetails } from "@/tools/inventory/shared";

const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? value as Record<string, unknown> : {};

function numberIn(value: unknown, max: number) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

function plain(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 180) : undefined;
}

export function steamAssetProperties(rows: unknown): Map<string, AssetDetails> {
  const values = new Map<string, AssetDetails>();
  if (!Array.isArray(rows)) return values;
  for (const row of rows) {
    if (!row || !Array.isArray(row.asset_properties)) continue;
    const asset: AssetDetails = {};
    for (const p of row.asset_properties) {
      switch (Number(p?.propertyid)) {
        case 1: asset.pattern = numberIn(p.int_value, 65535); break;
        case 2: asset.wear = numberIn(p.float_value, 1); break;
        case 5: asset.nameTag = plain(p.string_value); break;
        case 6: {
          const link = `steam://run/730//+csgo_econ_action_preview%20${p.string_value}`;
          if (validInspect(link)) asset.inspect = link;
          break;
        }
        case 7: asset.finish = numberIn(p.int_value, 65535); break;
      }
    }
    values.set(String(row.assetid), asset);
  }
  return values;
}

export function steamAttachments(rows: unknown): Pick<AssetDetails, "stickers" | "charms"> {
  if (!Array.isArray(rows)) return {};
  const result: Pick<AssetDetails, "stickers" | "charms"> = {};
  for (const row of rows) {
    const field = row?.name === "sticker_info" ? "stickers" : row?.name === "keychain_info" ? "charms" : null;
    if (!field || typeof row.value !== "string") continue;
    const html: string = row.value.slice(0, 24000);
    // Each image title describes one attachment, including duplicates. Never render Steam HTML.
    const labels = Array.from(html.matchAll(/<img\b[^>]*?\btitle="([^"]+)"/gi), m =>
      convert(m[1], { wordwrap: false }).replace(/^(?:Sticker|Charm):\s*/i, "").trim().slice(0, 180)).filter(Boolean);
    if (labels.length) result[field] = labels.slice(0, 10);
  }
  return result;
}

export function providerCopy(row: Record<string, unknown>): AssetDetails | undefined {
  const f = obj(row.float);
  const a: AssetDetails = {};
  if (/^\d{1,24}$/.test(String(row.assetid ?? ""))) a.assetId = String(row.assetid);
  const wear = numberIn(f.floatvalue, 1);
  if (wear !== undefined) a.wear = wear;
  const pattern = numberIn(f.paintseed, 65535);
  if (pattern !== undefined) a.pattern = pattern;
  const finish = numberIn(f.paintindex, 65535);
  if (finish !== undefined) a.finish = finish;
  const tag = plain(f.customname ?? row.nametag);
  if (tag) a.nameTag = tag;
  if (validInspect(row.inspectlink)) a.inspect = row.inspectlink;
  for (const [field, values] of [["stickers", f.stickers], ["charms", f.keychains]] as const) {
    if (Array.isArray(values)) a[field] = values.slice(0, 10).flatMap(v => {
      const name = plain(obj(v).name);
      return name ? [name] : [];
    });
  }
  return Object.keys(a).length ? a : undefined;
}
