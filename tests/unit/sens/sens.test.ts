import { describe, expect, it } from "vitest";
import {
  CS2_YAW, GAMES, SOURCE_GAMES, cm360, in360, convertDpi, convertSens, cs2Multiplier, degPerCm, degPerCount, edpi,
  fmt, fromCs2, gameCm360, round, roundForGame, sensCommand, sensFromCm360, sensFromDegPerCount, speedBand, toCs2, type GameId,
} from "@/tools/sens/sens.logic";

const BAD = [0, -1, NaN, Infinity, -Infinity];

describe("eDPI and cm/360", () => {
  it("eDPI = DPI × sens", () => {
    expect(edpi(800, 1.5)).toBeCloseTo(1200, 10);
    expect(edpi(400, 2)).toBeCloseTo(800, 10);
  });
  it("matches reference cm/360 values (m_yaw 0.022)", () => {
    expect(cm360(800, 1.5)).toBeCloseTo(34.636, 3); // 360 / (800 × 0.033) × 2.54
    expect(cm360(400, 2)).toBeCloseTo(51.955, 3);
    expect(cm360(800, 1)).toBeCloseTo(51.955, 3);
    expect(cm360(1600, 1)).toBeCloseTo(25.977, 3);
    expect(in360(800, 1.5)).toBeCloseTo(13.636, 3);
  });
  it("same eDPI gives same cm/360", () => {
    expect(cm360(400, 2)).toBeCloseTo(cm360(800, 1) as number, 10);
    expect(cm360(1600, 0.5)).toBeCloseTo(cm360(800, 1) as number, 10);
  });
  it("reverse: target cm/360 → sens round-trips", () => {
    const s = sensFromCm360(800, 40) as number;
    expect(s).toBeCloseTo(1.2989, 4);
    expect(cm360(800, s)).toBeCloseTo(40, 10);
    expect(sensFromCm360(800, cm360(800, 1.23) as number)).toBeCloseTo(1.23, 10);
  });
  it("degrees per cm", () => {
    expect(degPerCm(800, 1.5)).toBeCloseTo(360 / 34.636363, 4);
  });
  it("rejects invalid input", () => {
    for (const b of BAD) {
      expect(edpi(b, 1)).toBeNull();
      expect(edpi(800, b)).toBeNull();
      expect(cm360(b, 1)).toBeNull();
      expect(cm360(800, b)).toBeNull();
      expect(cm360(800, 1, b)).toBeNull();
      expect(sensFromCm360(b, 40)).toBeNull();
      expect(sensFromCm360(800, b)).toBeNull();
      expect(degPerCm(800, b)).toBeNull();
    }
  });
});

describe("DPI change", () => {
  it("new sens = old sens × old DPI ÷ new DPI", () => {
    expect(convertDpi(400, 2, 800)).toBeCloseTo(1, 10);
    expect(convertDpi(800, 1.5, 1600)).toBeCloseTo(0.75, 10);
    expect(convertDpi(1600, 0.6, 400)).toBeCloseTo(2.4, 10);
  });
  it("keeps eDPI and cm/360", () => {
    const n = convertDpi(800, 1.37, 1200) as number;
    expect(edpi(1200, n)).toBeCloseTo(edpi(800, 1.37) as number, 9);
    expect(cm360(1200, n)).toBeCloseTo(cm360(800, 1.37) as number, 9);
  });
  it("rejects invalid input", () => {
    for (const b of BAD) {
      expect(convertDpi(b, 1, 800)).toBeNull();
      expect(convertDpi(800, b, 800)).toBeNull();
      expect(convertDpi(800, 1, b)).toBeNull();
    }
  });
});

describe("cross-game conversion", () => {
  it("uses the documented yaw constants", () => {
    expect(CS2_YAW).toBe(0.022);
    expect(GAMES.valorant.yaw).toBe(0.07);
    expect(GAMES.overwatch.yaw).toBe(0.0066);
    expect(GAMES.apex.yaw).toBe(0.022);
    expect(GAMES.fortnite.yaw).toBe(0.005555);
  });
  it("Valorant → CS2 is × 3.181818", () => {
    expect(cs2Multiplier("valorant")).toBeCloseTo(3.181818, 6);
    expect(toCs2("valorant", 0.4)).toBeCloseTo(1.272727, 6);
    expect(toCs2("valorant", 1)).toBeCloseTo(3.181818, 6);
    expect(fromCs2("valorant", 1.5)).toBeCloseTo(0.471429, 6); // csdb.gg reference: 0.471
    expect(fromCs2("valorant", 3.09)).toBeCloseTo(0.9711, 4);
  });
  it("Overwatch 2 → CS2 is × 0.3 (÷ 3.3333)", () => {
    expect(cs2Multiplier("overwatch")).toBeCloseTo(0.3, 10);
    expect(toCs2("overwatch", 5)).toBeCloseTo(1.5, 10); // csdb.gg reference
    expect(fromCs2("overwatch", 3.09)).toBeCloseTo(10.3, 10);
  });
  it("Apex Legends and CS:GO are 1:1", () => {
    expect(cs2Multiplier("apex")).toBe(1);
    expect(toCs2("apex", 1.7)).toBeCloseTo(1.7, 12);
    expect(toCs2("cs2", 2.2)).toBeCloseTo(2.2, 12);
  });
  it("Fortnite % → CS2 is × 0.2525 (CS2 1 = 3.96 %)", () => {
    expect(cs2Multiplier("fortnite")).toBeCloseTo(0.2525, 6);
    expect(fromCs2("fortnite", 1)).toBeCloseTo(3.9604, 4);
    expect(fromCs2("fortnite", 1.5)).toBeCloseTo(5.9406, 4); // csdb.gg reference: 5.941
    expect(toCs2("fortnite", 6)).toBeCloseTo(1.515, 6);
  });
  it("PUBG matches the published reference table", () => {
    // SteamDB sens-converter table (same DPI): PUBG 30/35/40/45/50 → CS2 0.804/1.012/1.275/1.605/2.02
    const ref: [number, number][] = [[30, 0.804], [35, 1.012], [40, 1.275], [45, 1.605], [50, 2.02]];
    for (const [p, c] of ref) expect(Math.abs((toCs2("pubg", p) as number) - c)).toBeLessThan(0.0011);
    expect(fromCs2("pubg", 1)).toBeCloseTo(34.732, 2); // "CS2 sens 1 in PUBG = 34.732"
    expect(gameCm360("pubg", 800, 40)).toBeCloseTo(40.76, 1); // "PUBG 40 at 800 DPI: 40.8 cm"
  });
  it("PUBG grows tenfold every 50 steps", () => {
    expect((degPerCount("pubg", 100) as number) / (degPerCount("pubg", 50) as number)).toBeCloseTo(10, 9);
    expect((toCs2("pubg", 60) as number) / (toCs2("pubg", 10) as number)).toBeCloseTo(10, 9);
  });
  it("PUBG rejects values off the slider", () => {
    expect(toCs2("pubg", 101)).toBeNull();
    expect(toCs2("pubg", 0)).toBeNull();
  });
  it("round-trips every game through CS2", () => {
    for (const g of SOURCE_GAMES) {
      const s = GAMES[g].example;
      const c = toCs2(g, s) as number;
      expect(c).toBeGreaterThan(0);
      expect(fromCs2(g, c)).toBeCloseTo(s, 9);
    }
  });
  it("conversion preserves cm/360 at the same DPI", () => {
    for (const g of SOURCE_GAMES) {
      const s = GAMES[g].example;
      expect(cm360(800, toCs2(g, s) as number)).toBeCloseTo(gameCm360(g, 800, s) as number, 9);
    }
  });
  it("converts between two non-CS games", () => {
    expect(convertSens("valorant", "overwatch", 0.3)).toBeCloseTo(3.181818, 5);
  });
  it("rejects invalid input for every game", () => {
    for (const g of SOURCE_GAMES) for (const b of BAD) {
      expect(toCs2(g, b)).toBeNull();
      expect(fromCs2(g, b)).toBeNull();
      expect(degPerCount(g, b)).toBeNull();
      expect(sensFromDegPerCount(g, b)).toBeNull();
      expect(gameCm360(g, b, 1)).toBeNull();
    }
    expect(degPerCount("nope" as GameId, 1)).toBeNull();
  });
});

describe("formatting and bands", () => {
  it("round and fmt", () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(fmt(1.5, 3)).toBe("1.5");
    expect(fmt(1.27272727, 3)).toBe("1.273");
    expect(fmt(NaN)).toBe("–");
    expect(sensCommand(1.2727272)).toBe("sensitivity 1.273");
    expect(sensCommand(2)).toBe("sensitivity 2");
  });
  it("speed bands are by distance", () => {
    expect(speedBand(80)).toBe("very-low");
    expect(speedBand(51.95)).toBe("low");
    expect(speedBand(34.6)).toBe("medium");
    expect(speedBand(25)).toBe("high");
    expect(speedBand(12)).toBe("very-high");
    for (const b of BAD) expect(speedBand(b)).toBeNull();
  });
  it("roundForGame rounds to menu precision and reports drift", () => {
    const r = roundForGame("pubg", 34.732, 800)!;
    expect(r.value).toBe(35);
    expect(r.driftPct as number).toBeLessThan(0); // 35 is faster → fewer cm
    const v = roundForGame("valorant", 0.4714286, 800)!;
    expect(v.value).toBe(0.471);
    expect(Math.abs(v.driftPct as number)).toBeLessThan(0.2);
    expect(roundForGame("apex", NaN, 800)).toBeNull();
  });
});
