import { describe, expect, it } from "vitest";
import { ANTICIPATION_MS, MAX_DELAY_MS, MIN_DELAY_MS, TRIALS, isAnticipation, randomDelay, summarize } from "@/tools/practice/reaction.logic";
import { mulberry32 } from "@/tools/practice/rng";

describe("reaction test logic", () => {
  it("uses five trials", () => {
    expect(TRIALS).toBe(5);
  });

  it("keeps the random delay inside its bounds", () => {
    const rng = mulberry32(5);
    for (let i = 0; i < 1000; i++) {
      const d = randomDelay(rng);
      expect(d).toBeGreaterThanOrEqual(MIN_DELAY_MS);
      expect(d).toBeLessThanOrEqual(MAX_DELAY_MS);
    }
    expect(randomDelay(() => 0)).toBe(MIN_DELAY_MS);
    expect(randomDelay(() => 0.999999)).toBe(MAX_DELAY_MS);
  });

  it("summarises five trials", () => {
    expect(summarize([250, 230, 270, 240, 260])).toEqual({ count: 5, average: 250, best: 230, worst: 270, median: 250, spread: 40 });
  });

  it("rounds, handles even counts and ignores invalid values", () => {
    expect(summarize([201.4, 198.6])).toEqual({ count: 2, average: 200, best: 199, worst: 201, median: 200, spread: 3 });
    expect(summarize([NaN, -1, 300])?.count).toBe(1);
    expect(summarize([])).toBeNull();
  });

  it("flags implausibly fast responses", () => {
    expect(isAnticipation(ANTICIPATION_MS - 1)).toBe(true);
    expect(isAnticipation(ANTICIPATION_MS)).toBe(false);
  });
});
