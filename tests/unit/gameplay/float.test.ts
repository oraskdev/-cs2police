import { describe, expect, it } from "vitest";
import { EXTERIORS, exteriorOf, formatFloat, maxAverageFor, normalizeFloat, positionInExterior, possibleExteriors, tradeUp, type TradeInput } from "@/tools/gameplay/float.logic";

describe("exterior from float", () => {
  it("uses the standard wear bands", () => {
    expect(EXTERIORS.map((e) => [e.min, e.max])).toEqual([[0, 0.07], [0.07, 0.15], [0.15, 0.38], [0.38, 0.45], [0.45, 1]]);
    const name = (f: number) => exteriorOf(f)?.name;
    expect(name(0)).toBe("Factory New");
    expect(name(0.0699999)).toBe("Factory New");
    expect(name(0.07)).toBe("Minimal Wear");
    expect(name(0.15)).toBe("Field-Tested");
    expect(name(0.3799)).toBe("Field-Tested");
    expect(name(0.38)).toBe("Well-Worn");
    expect(name(0.45)).toBe("Battle-Scarred");
    expect(name(1)).toBe("Battle-Scarred");
  });
  it("rejects values outside 0-1", () => {
    expect(exteriorOf(-0.01)).toBeNull();
    expect(exteriorOf(1.01)).toBeNull();
    expect(exteriorOf(NaN)).toBeNull();
  });
  it("reports position within the band and possible exteriors", () => {
    expect(positionInExterior(0.035)).toBeCloseTo(0.5, 10);
    expect(possibleExteriors(0, 1).map((e) => e.id)).toEqual(["FN", "MW", "FT", "WW", "BS"]);
    expect(possibleExteriors(0.06, 0.8).map((e) => e.id)).toEqual(["FN", "MW", "FT", "WW", "BS"]);
    expect(possibleExteriors(0, 0.08).map((e) => e.id)).toEqual(["FN", "MW"]);
    expect(possibleExteriors(0.1, 0.38).map((e) => e.id)).toEqual(["MW", "FT"]);
    expect(possibleExteriors(0.5, 0.2)).toEqual([]);
  });
});

describe("trade-up output float", () => {
  const ten = (float: number, min = 0, max = 1): TradeInput[] => Array.from({ length: 10 }, () => ({ float, min, max }));

  it("normalises each input inside its own range (current method)", () => {
    expect(normalizeFloat({ float: 0.1, min: 0.06, max: 0.8 })).toBeCloseTo(0.054054, 6);
    const r = tradeUp(ten(0.1, 0.06, 0.8), 0, 1, 10);
    if (!r.ok) throw new Error(r.error);
    expect(r.output).toBeCloseTo(0.054054, 6);
    expect(r.outputExterior.id).toBe("FN");
    // the legacy method would have produced Minimal Wear from the same inputs
    expect(r.legacyOutput).toBeCloseTo(0.1, 10);
    expect(r.legacyExterior.id).toBe("MW");
  });
  it("matches the legacy formula when every input has the full 0-1 range", () => {
    const r = tradeUp(ten(0.2), 0.06, 0.8, 10);
    if (!r.ok) throw new Error(r.error);
    expect(r.output).toBeCloseTo(0.06 + 0.2 * 0.74, 10); // 0.208
    expect(r.output).toBeCloseTo(r.legacyOutput, 12);
    expect(r.outputExterior.id).toBe("FT");
  });
  it("averages mixed inputs", () => {
    const inputs: TradeInput[] = [...Array.from({ length: 5 }, () => ({ float: 0.03, min: 0, max: 0.5 })), ...Array.from({ length: 5 }, () => ({ float: 0.25, min: 0.1, max: 0.6 }))];
    const r = tradeUp(inputs, 0, 0.7, 10);
    if (!r.ok) throw new Error(r.error);
    expect(r.avgNormalized).toBeCloseTo((0.06 + 0.3) / 2, 10); // 0.18
    expect(r.avgRaw).toBeCloseTo(0.14, 10);
    expect(r.output).toBeCloseTo(0.126, 10);
    expect(r.legacyOutput).toBeCloseTo(0.098, 10);
  });
  it("supports the five-input Covert contract", () => {
    const r = tradeUp(ten(0.5).slice(0, 5), 0.06, 0.8, 5);
    if (!r.ok) throw new Error(r.error);
    expect(r.count).toBe(5);
    expect(r.output).toBeCloseTo(0.43, 10);
    expect(r.outputExterior.id).toBe("WW");
  });
  it("validates input", () => {
    expect(tradeUp([], 0, 1)).toMatchObject({ ok: false });
    expect(tradeUp(ten(0.1).slice(0, 9), 0, 1, 10)).toMatchObject({ ok: false, error: expect.stringMatching(/exactly 10/) });
    expect(tradeUp(ten(0.1), 0.5, 0.5)).toMatchObject({ ok: false });
    expect(tradeUp(ten(0.9, 0, 0.8), 0, 1)).toMatchObject({ ok: false, error: expect.stringMatching(/outside that skin/) });
    expect(tradeUp(ten(1.2), 0, 1)).toMatchObject({ ok: false });
  });
  it("finds the highest average that still gives a target exterior", () => {
    expect(maxAverageFor(0.07, 0, 1)).toBeCloseTo(0.07, 12);
    expect(maxAverageFor(0.07, 0, 0.5)).toBeCloseTo(0.14, 12);
    expect(maxAverageFor(0.07, 0.06, 0.8)).toBeCloseTo(0.0135135, 6);
    expect(maxAverageFor(0.07, 0.1, 0.8)).toBeNull();
    expect(maxAverageFor(0.45, 0, 0.3)).toBe(1);
    expect(formatFloat(0.0540540540)).toBe("0.054054");
  });
});
