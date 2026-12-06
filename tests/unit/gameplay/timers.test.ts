import { describe, expect, it } from "vitest";
import { TIMES, TIMINGS, TIMER_SOURCES } from "@/tools/gameplay/timers.data";
import { bombPhase, canDefuse, crossedMark, defuseTime, formatClock, lastDefuseStart, phaseText, remainingSeconds } from "@/tools/gameplay/timers.logic";

describe("timer data", () => {
  it("holds the verified competitive values", () => {
    expect(TIMES).toMatchObject({ freezeTime: 15, buyTime: 20, bombTimer: 40, defuseNoKit: 10, defuseKit: 5, molotovFlame: 7, incendiaryFlame: 5.5, zeusRecharge: 30 });
    expect(Math.floor(TIMES.roundTime)).toBe(115);
    expect(formatClock(Math.floor(TIMES.roundTime))).toBe("1:55");
  });
  it("every row cites a known source and no unverifiable smoke/flash values are listed", () => {
    for (const r of TIMINGS) expect(TIMER_SOURCES[r.source]).toBeDefined();
    expect(TIMINGS.some((r) => /smoke grenade|flashbang|decoy/i.test(r.name))).toBe(false);
  });
});

describe("defuse calculator", () => {
  it("needs 10 s without a kit and 5 s with one", () => {
    expect(defuseTime(false)).toBe(10);
    expect(defuseTime(true)).toBe(5);
    expect(lastDefuseStart(true)).toBe(5);
  });
  it("judges the remaining time", () => {
    expect(canDefuse(10, false)).toMatchObject({ possible: true, margin: 0 });
    expect(canDefuse(9.9, false)).toMatchObject({ possible: false, margin: -0.1 });
    expect(canDefuse(9.9, true)).toMatchObject({ possible: true, margin: 4.9 });
    expect(canDefuse(4.9, true).possible).toBe(false);
  });
  it("subtracts travel time", () => {
    expect(canDefuse(12, true, 6)).toMatchObject({ possible: true, startAt: 6, margin: 1 });
    expect(canDefuse(12, true, 8)).toMatchObject({ possible: false, startAt: 4, margin: -1 });
    expect(canDefuse(NaN, true, -5)).toMatchObject({ possible: false, startAt: 0 });
  });
  it("classifies bomb phases", () => {
    expect([40, 10, 9.99, 5, 4.99, 0].map(bombPhase)).toEqual(["safe", "safe", "kit-only", "kit-only", "too-late", "exploded"]);
    expect(phaseText("kit-only")).toMatch(/only possible with a kit/);
  });
});

describe("countdown helpers", () => {
  it("computes remaining time and never goes negative", () => {
    expect(remainingSeconds(40, 1000, 11000)).toBe(30);
    expect(remainingSeconds(40, 1000, 99000)).toBe(0);
  });
  it("formats clocks", () => {
    expect(formatClock(115)).toBe("1:55");
    expect(formatClock(39.2)).toBe("0:40");
    expect(formatClock(9.87, true)).toBe("9.8 s");
    expect(formatClock(0)).toBe("0:00");
  });
  it("announces each mark once", () => {
    expect(crossedMark(40.5, 39.9)).toBe(40);
    expect(crossedMark(10.02, 9.98)).toBe(10);
    expect(crossedMark(9.98, 9.5)).toBeNull();
    expect(crossedMark(0.1, 0)).toBe(0);
  });
});
