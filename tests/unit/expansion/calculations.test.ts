import { describe,it,expect } from "vitest";
import { calculate,faceitLevel } from "../../../src/tools/expansion/calculations";
import { EXPANSION } from "../../../src/tools/expansion/catalog";
describe("expansion calculators",()=>{
  // The 11 data-dependent placeholders were replaced by real tools in the research and training groups.
  it("has 39 unique, functional entries and no placeholders",()=>{expect(EXPANSION).toHaveLength(39);expect(new Set(EXPANSION.map(s=>s.slug)).size).toBe(39);expect(EXPANSION.filter(s=>s.mode==="pending")).toHaveLength(0);});
  for(const s of EXPANSION.filter(x=>x.mode==="calc"))it("calculates valid defaults: "+s.slug,()=>{const v=s.fields!.map(f=>f.initial);const rows=calculate(s.slug,v);expect(rows.length).toBeGreaterThan(0);expect(rows.flat().join(" ")).not.toMatch(/NaN|Infinity/);expect(()=>calculate(s.slug,[])).toThrow();});
  it("calculates K/D and refuses invalid percentages",()=>{expect(calculate("cs2-kd-calculator",[20,10])[0][1]).toBe("2.00");expect(()=>calculate("cs2-kast-calculator",[25,24])).toThrow();});
  it("handles zero death count",()=>expect(calculate("cs2-kd-calculator",[20,0])[0][1]).toContain("Undefined"));
  it("uses official FACEIT level boundaries",()=>{expect(faceitLevel(500)).toBe(1);expect(faceitLevel(501)).toBe(2);expect(faceitLevel(2001)).toBe(10);});
  it("calculates market fees and XP",()=>{expect(calculate("steam-market-fee-calculator",[10,5,10])[2][1]).toBe("$11.50");expect(calculate("steam-level-xp-calculator",[0,20])[0][1]).toBe("3,000");});
  it("rejects inverted wear ranges",()=>expect(()=>calculate("cs2-skin-wear-checker",[.8,.1])).toThrow());
});
