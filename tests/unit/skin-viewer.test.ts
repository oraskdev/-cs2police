import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { getTool } from "@/tools/registry";
import { decodeImage, encodeImage } from "@/tools/research/shared";
import { canDecorate, imageOf, inspect, market, matchName, ranges, sliderMax, wearIndex, wearPoint, type Finish } from "@/tools/viewer/model";

const catalog: Finish[] = JSON.parse(gunzipSync(readFileSync("src/tools/research/data/viewer.json.gz")).toString());
const get = (slug: string) => catalog.find(s => s.slug === slug)!;
describe("CS2 Skin Viewer", () => {
  it("registers a live tool with working related links and distinct catalog anchors", () => {
    const viewer = getTool("cs2-skin-viewer")!;
    expect(viewer.status).toBe("live");
    for (const slug of viewer.related) expect(getTool(slug), slug).toBeDefined();
    expect(catalog.length).toBeGreaterThan(1900);
    expect(new Set(catalog.map(s => s.slug)).size).toBe(catalog.length);
    expect(matchName("AK-47 | Case Hardened", "case ak47")).toBe(true);
    expect(matchName("AK-47 | Case Hardened", "redline")).toBe(false);
  });
  it("only offers valid grades and Valve images for each finish", () => {
    for (const s of catalog) {
      expect(s.def).toBeGreaterThan(0);
      expect(s.variants.length).toBeGreaterThan(0);
      for (const v of s.variants) {
        expect(v.images.length).toBeGreaterThan(0);
        for (const img of v.images) expect(encodeImage(decodeImage(img))).toEqual(img);
        if (!s.max) continue;
        expect(v.byWear[wearIndex(sliderMax(s))]).toBeGreaterThanOrEqual(0);
        v.byWear.forEach((i,g) => {
          expect(i>=0).toBe(s.min < ranges[g+1] && s.max > ranges[g]);
          if (i>=0) {
            expect(wearIndex(wearPoint(s,g))).toBe(g);
            expect(v.images[i]).toBeTruthy();
          }
        });
      }
    }
  });
  it("changes artwork across grades and selects the market listing for that condition", () => {
    const item = get("ak-47-redline"), v = item.variants[0];
    expect(imageOf(v,.1)).not.toEqual(imageOf(v,.6));
    expect(decodeURIComponent(market(item,.15))).toBe("https://steamcommunity.com/market/listings/730/AK-47 | Redline (Field-Tested)");
    expect(wearIndex(sliderMax(get("ak-47-bloodsport")))).toBe(3);
    expect(market(get("bayonet"),0)).not.toContain("(");
  });
  it("matches an independent CS2 inspect library fixture with float, seed and sticker", () => {
    const item = get("ak-47-case-hardened");
    expect(inspect(item,item.variants[0],.15,661,[37])).toBe("steam://rungame/730/76561202255233023/+csgo_econ_action_preview%20001807202C389AB3E6F0034095056204080010254CFED6F4");
    expect(inspect(item,item.variants[0],.15,1001,[1,2,3,4,5,6])).toBe(inspect(item,item.variants[0],.15,1000,[1,2,3,4,5]));
  });
  it("uses distinct phase IDs and omits unsupported stickers", () => {
    const item = get("karambit-doppler");
    const ruby = item.variants.find(v=>v.phase==="Ruby")!, sapphire = item.variants.find(v=>v.phase==="Sapphire")!;
    expect([ruby.paint,sapphire.paint]).toEqual([415,416]);
    expect(canDecorate(item)).toBe(false);
    expect(inspect(item,ruby,.04,1,[37])).toBe(inspect(item,ruby,.04,1,[]));
    expect(inspect(item,ruby,.04,1,[])).not.toBe(inspect(item,sapphire,.04,1,[]));
  });
});
