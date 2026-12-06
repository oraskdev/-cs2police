import { describe, expect, it } from "vitest";
import { REFRESH_RATES, fpsFromMs, frameTimeMs, framesPerRefresh, msSaved, refreshRow, refreshTable, tickIntervalMs } from "@/tools/sens/frametime.logic";

const BAD = [0, -1, NaN, Infinity];

describe("frame time", () => {
  it("fps → ms reference values", () => {
    expect(frameTimeMs(60)).toBeCloseTo(16.6667, 4);
    expect(frameTimeMs(144)).toBeCloseTo(6.9444, 4);
    expect(frameTimeMs(240)).toBeCloseTo(4.1667, 4);
    expect(frameTimeMs(360)).toBeCloseTo(2.7778, 4);
    expect(frameTimeMs(480)).toBeCloseTo(2.0833, 4);
    expect(frameTimeMs(540)).toBeCloseTo(1.8519, 4);
    expect(frameTimeMs(1000)).toBe(1);
  });
  it("ms → fps and round-trip", () => {
    expect(fpsFromMs(5)).toBe(200);
    expect(fpsFromMs(frameTimeMs(237) as number)).toBeCloseTo(237, 9);
  });
  it("frames per refresh", () => {
    expect(framesPerRefresh(300, 144)).toBeCloseTo(2.0833, 4);
    expect(framesPerRefresh(120, 240)).toBe(0.5);
    const r = refreshRow(300, 144)!;
    expect(r.relation).toBe("above");
    expect(r.shownShare).toBeCloseTo(0.48, 10);
    expect(refreshRow(120, 240)!.relation).toBe("below");
    expect(refreshRow(120, 240)!.refreshesPerFrame).toBe(2);
    expect(refreshRow(120, 240)!.shownShare).toBe(1);
    expect(refreshRow(240, 240)!.relation).toBe("equal");
  });
  it("table covers all standard rates", () => {
    const t = refreshTable(300);
    expect(t.map((r) => r.hz)).toEqual([...REFRESH_RATES]);
    expect(REFRESH_RATES).toEqual([60, 120, 144, 240, 360, 480, 540]);
  });
  it("ms saved shows diminishing returns", () => {
    expect(msSaved(60, 144)).toBeCloseTo(9.7222, 4);
    expect(msSaved(240, 360)).toBeCloseTo(1.3889, 4);
    expect(msSaved(144, 60) as number).toBeLessThan(0);
  });
  it("tick interval", () => { expect(tickIntervalMs()).toBeCloseTo(15.625, 6); });
  it("rejects invalid input", () => {
    for (const b of BAD) {
      expect(frameTimeMs(b)).toBeNull();
      expect(fpsFromMs(b)).toBeNull();
      expect(framesPerRefresh(b, 144)).toBeNull();
      expect(framesPerRefresh(144, b)).toBeNull();
      expect(refreshRow(b, 144)).toBeNull();
      expect(msSaved(b, 144)).toBeNull();
      expect(refreshTable(b)).toEqual([]);
    }
  });
});
