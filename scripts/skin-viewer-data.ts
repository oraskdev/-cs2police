/** Run after refreshing ByMykel. Only retain IDs and Valve image references from the matching revision. */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { catalogRows } from "../src/lib/skins/catalog";
import { encodeImage, type SkinDataset, type StickerDataset, WEARS } from "../src/tools/research/shared";
import doppler from "../src/tools/research/data/doppler.json";
import type { Finish } from "../src/tools/viewer/model";

const dir = "src/tools/research/data/";
const read = (name: string) => JSON.parse(gunzipSync(readFileSync(dir + name + ".json.gz")).toString());
type Raw = { name: string; stattrak: boolean; souvenir: boolean; weapon: { weapon_id: number }; wear: { name: string } | null; paint_index: string | null; image: string };
async function main() {
  const skins: SkinDataset = read("skins");
  const stickers: StickerDataset = read("stickers");
  const rev = skins.source.commit;
  if (rev !== doppler.source.commit) throw Error("Mismatched phase data");
  const url = "https://raw.githubusercontent.com/ByMykel/CSGO-API/" + rev + "/public/api/en/skins_not_grouped.json";
  const raw: Raw[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await (await fetch(url)).json();
  const grouped = new Map<string, Raw[]>();
  for (const item of raw) {
    if (item.stattrak || (item.souvenir && item.paint_index !== "800")) continue;
    const name = (item.wear ? item.name.slice(0, -(item.wear.name.length + 3)) : item.name).replace(/^Souvenir /, "");
    const group = grouped.get(name) ?? [];
    group.push(item);
    grouped.set(name, group);
  }
  const result: Finish[] = [];
  for (const skin of catalogRows(skins, stickers, rev)) {
    if (skin.kind !== "skin") continue;
    const rows = grouped.get(skin.name) ?? [];
    const paints = [...new Set(rows.map(x => Number(x.paint_index ?? 0)))];
    const variants = paints.map(paint => {
      const matching = rows.filter(x => Number(x.paint_index ?? 0) === paint);
      const phase = doppler.entries.find(x => x.weapon === skin.weapon && x.paintIndex === paint && x.finish === skin.finish);
      const images = [...new Set(matching.map(x => encodeImage(x.image)).filter(Boolean))];
      const byWear = WEARS.map(w => images.indexOf(encodeImage(matching.find(x => x.wear?.name === w)?.image)));
      return { paint, phase: phase?.phase ?? "", images, byWear };
    });
    const row = rows[0];
    if (!row || !variants.length || !variants[0].images.length) throw Error("Missing preview " + skin.name);
    result.push({ slug: skin.slug, name: skin.name, category: skin.category ?? "", def: row.weapon.weapon_id, souvenir: !!row.souvenir,
      min: skin.minFloat ?? 0, max: skin.maxFloat ?? 0, variants });
  }
  console.log("Finishes", result.length, "variants", result.flatMap(x => x.variants).length);
  writeFileSync(dir + "viewer.json.gz", gzipSync(JSON.stringify(result), {level: 9}));
}
main().catch(err => { console.error(err); process.exitCode = 1; });
