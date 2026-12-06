import { describe, expect, it } from "vitest";
import { ASPECT_FAMILIES, COMMON_RESOLUTIONS, aspectInfo, baseVFov, gcd, hFovForAspect, nearestFamily, stretchInfo } from "@/tools/sens/resolution.logic";

const BAD = [0, -5, NaN, Infinity, 0.4];

describe("aspect ratio", () => {
  it("gcd", () => { expect(gcd(1920, 1080)).toBe(120); expect(gcd(7, 0)).toBe(7); });
  it("identifies common ratios", () => {
    expect(aspectInfo(1920, 1080)!.exact).toBe("16:9");
    expect(aspectInfo(1280, 960)!.exact).toBe("4:3");
    expect(aspectInfo(1280, 1024)!.exact).toBe("5:4");
    expect(aspectInfo(1680, 1050)!.exact).toBe("8:5");
    expect(aspectInfo(1680, 1050)!.family!.id).toBe("16:10");
    expect(aspectInfo(3440, 1440)!.exact).toBe("43:18");
    expect(aspectInfo(3440, 1440)!.family!.id).toBe("21:9");
    expect(aspectInfo(2560, 1080)!.family!.id).toBe("21:9");
    expect(aspectInfo(1366, 768)!.family!.id).toBe("16:9");
    expect(aspectInfo(1000, 1000)!.family).toBeNull();
  });
  it("pixel count vs 1920×1080", () => {
    const a = aspectInfo(1280, 960)!;
    expect(a.pixels).toBe(1228800);
    expect(a.vs1080).toBeCloseTo(0.59259, 5);
    expect(a.vs1080Pct).toBeCloseTo(-40.741, 3);
    expect(aspectInfo(1920, 1080)!.vs1080Pct).toBeCloseTo(0, 12);
    expect(aspectInfo(2560, 1440)!.vs1080).toBeCloseTo(1.77778, 5);
  });
  it("every listed resolution belongs to its family", () => {
    for (const f of ASPECT_FAMILIES) for (const [w, h] of COMMON_RESOLUTIONS[f.id]) expect(nearestFamily(w / h)!.id).toBe(f.id);
  });
  it("rejects invalid sizes", () => {
    for (const b of BAD) { expect(aspectInfo(b, 1080)).toBeNull(); expect(aspectInfo(1920, b)).toBeNull(); }
  });
});

describe("Hor+ FOV", () => {
  it("reference values", () => {
    expect(baseVFov()).toBeCloseTo(73.74, 2);
    expect(hFovForAspect(4 / 3)).toBeCloseTo(90, 10);
    expect(hFovForAspect(16 / 9)).toBeCloseTo(106.26, 2);
    expect(hFovForAspect(16 / 10)).toBeCloseTo(100.39, 2);
    expect(hFovForAspect(5 / 4)).toBeCloseTo(86.3, 1);
    expect(hFovForAspect(64 / 27)).toBeCloseTo(121.28, 2);
  });
  it("rejects invalid aspect", () => { for (const b of [0, -1, NaN, Infinity]) expect(hFovForAspect(b)).toBeNull(); });
});

describe("stretched resolution", () => {
  it("4:3 on 16:9", () => {
    const s = stretchInfo(1280, 960, 1920, 1080)!;
    expect(s.stretch).toBeCloseTo(4 / 3, 10);
    expect(s.widerPct).toBeCloseTo(33.333, 3);
    expect(s.hFov).toBeCloseTo(90, 10);
    expect(s.nativeHFov).toBeCloseTo(106.26, 2);
    expect(s.fovLost).toBeCloseTo(16.26, 2);
    expect(s.barImageShare).toBeCloseTo(0.75, 10);
    expect(s.barImagePx).toBeCloseTo(1440, 8);
    expect(s.barPx).toBeCloseTo(240, 8);
    expect(s.pxScaleX).toBeCloseTo(1.5, 10);
    expect(s.pxScaleY).toBeCloseTo(1.125, 10);
    expect(s.pixelShare).toBeCloseTo(0.59259, 5);
    expect(s.narrower).toBe(true);
  });
  it("5:4 and 16:10 on 16:9", () => {
    expect(stretchInfo(1280, 1024, 1920, 1080)!.stretch).toBeCloseTo(1.42222, 5);
    expect(stretchInfo(1680, 1050, 1920, 1080)!.stretch).toBeCloseTo(1.11111, 5);
    expect(stretchInfo(1680, 1050, 1920, 1080)!.hFov).toBeCloseTo(100.39, 2);
  });
  it("native resolution is not stretched", () => {
    const s = stretchInfo(1920, 1080, 2560, 1440)!;
    expect(s.stretch).toBeCloseTo(1, 12);
    expect(s.narrower).toBe(false);
    expect(s.barPx).toBeCloseTo(0, 9);
  });
  it("rejects invalid input", () => {
    for (const b of BAD) {
      expect(stretchInfo(b, 960, 1920, 1080)).toBeNull();
      expect(stretchInfo(1280, b, 1920, 1080)).toBeNull();
      expect(stretchInfo(1280, 960, b, 1080)).toBeNull();
      expect(stretchInfo(1280, 960, 1920, b)).toBeNull();
    }
  });
});
