import { describe, expect, it } from "vitest";
import { ZOOM_LEVELS, focalMatchRatio, magnification, ratioForScopedCm360, sameCm360Ratio, scopedCm360, scopedSens, zoomMultiplier } from "@/tools/sens/zoom.logic";
import { cm360 } from "@/tools/sens/sens.logic";

const BAD = [0, -1, NaN, Infinity];

describe("zoom sensitivity", () => {
  it("has the standard zoom FOVs", () => {
    const f = (id: string) => ZOOM_LEVELS.find((z) => z.id === id)!.fov;
    expect(f("awp-1")).toBe(40);
    expect(f("awp-2")).toBe(10);
    expect(f("ssg-1")).toBe(40);
    expect(f("ssg-2")).toBe(15);
    expect(f("aug")).toBe(45);
  });
  it("scoped sens = sens × ratio × fov / 90", () => {
    expect(zoomMultiplier(1, 40)).toBeCloseTo(0.444444, 6);
    expect(scopedSens(0.85, 1, 40)).toBeCloseTo(0.377778, 6); // community reference example
    expect(zoomMultiplier(1, 45)).toBeCloseTo(0.5, 10); // AUG/SG halve sensitivity at ratio 1
    expect(zoomMultiplier(1, 10)).toBeCloseTo(1 / 9, 10); // AWP 2nd zoom ÷ 9
  });
  it("scoped cm/360", () => {
    const hip = cm360(800, 1.5) as number;
    expect(scopedCm360(800, 1.5, 1, 40)).toBeCloseTo(hip * 2.25, 9);
    expect(scopedCm360(800, 1.5, 1, 40)).toBeCloseTo(77.93, 2);
    expect(scopedCm360(800, 1.5, 1, 10)).toBeCloseTo(hip * 9, 9);
  });
  it("focal-length match reproduces 0.818933 for 40° FOV", () => {
    expect(focalMatchRatio(40)).toBeCloseTo(0.818933, 6);
    expect(focalMatchRatio(10)).toBeCloseTo(0.78739, 4);
    expect(magnification(40)).toBeCloseTo(2.74748, 4);
    expect(magnification(90)).toBeCloseTo(1, 12);
  });
  it("same-cm/360 ratio and reverse solve", () => {
    expect(sameCm360Ratio(40)).toBeCloseTo(2.25, 10);
    const r = ratioForScopedCm360(800, 1.5, 40, 60) as number;
    expect(scopedCm360(800, 1.5, r, 40)).toBeCloseTo(60, 9);
  });
  it("rejects invalid input", () => {
    for (const b of BAD) {
      expect(zoomMultiplier(b, 40)).toBeNull();
      expect(zoomMultiplier(1, b)).toBeNull();
      expect(scopedSens(b, 1, 40)).toBeNull();
      expect(scopedCm360(b, 1, 1, 40)).toBeNull();
      expect(magnification(b)).toBeNull();
      expect(focalMatchRatio(b)).toBeNull();
      expect(ratioForScopedCm360(800, 1.5, 40, b)).toBeNull();
    }
    expect(magnification(180)).toBeNull();
  });
});
