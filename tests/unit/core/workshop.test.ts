import { describe, expect, it } from "vitest";
import catalog from "@/tools/workshop/catalog.json";
import slugs from "@/tools/workshop/slugs.json";
import { calculate } from "@/tools/workshop/logic";
import { formulas } from "@/tools/workshop/formulas";
import examples from "./workshop-examples.json";

describe("CS2 comparison tools and command builders", () => {
  it("registers a unique calculator and example for every URL", () => {
    expect(slugs.length).toBe(70);
    expect(slugs).toEqual(catalog.map((t) => t.slug));
    expect(Object.keys(formulas)).toEqual(slugs);
    expect(Object.keys(examples)).toEqual(slugs);
  });
  for (const t of catalog) {
    it(t.slug, () => {
      const inputs = t.fields.map((f) => String(f.initial));
      const actual = calculate(t.slug, t.fields, inputs);
      const expected = examples[t.slug as keyof typeof examples];
      if (typeof expected === "string") expect(actual).toBe(expected);
      else expect(actual).toBeCloseTo(expected, 3);
      expect(calculate(t.slug, t.fields, ["", ...inputs.slice(1)])).toBeNull();
      expect(calculate(t.slug, t.fields, ["-1", ...inputs.slice(1)])).toBeNull();
      expect(calculate(t.slug, t.fields, ["Infinity", ...inputs.slice(1)])).toBeNull();
    });
  }
  it("constrains rewards, sample populations and command values", () => {
    const run = (slug: string, ...values: string[]) => calculate(slug, catalog.find((t) => t.slug === slug)!.fields, values);
    expect(run("passive-income-with-cs2police", "168")).toBe(1.68);
    expect(run("passive-income-with-cs2police", "169")).toBeNull();
    expect(run("passive-income-with-cs2police", "1.5")).toBeNull();
    expect(run("cs2-reward-streak-planner", "7", "1")).toBeNull();
    expect(run("cs2-reward-skin-value-matcher", "1.67", "1.69")).toBe(1.67);
    expect(run("cs2-trade-coverage", "11", "10")).toBeNull();
    expect(run("cs2-crosshair-rgb-commands", "255", "256", "2")).toBeNull();
    expect(run("cs2-series-win-probability", "100", "100", "0")).toBe(100);
  });
});
