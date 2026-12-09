import { describe, expect, it } from "vitest";
import { addDays, calloutsAnswered, monthlySeries, personalBests, streaks, weekStart, weeklyGoalProgress, weeklySeries, type Rec } from "@/lib/training/stats";

const at = (day: string, h = 12) => `${day}T${String(h).padStart(2, "0")}:00:00.000Z`;

describe("streaks", () => {
  it("counts consecutive UTC days and the longest run", () => {
    const s = streaks(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-06", "2026-12-07"], "2026-12-07");
    expect(s).toEqual({ current: 2, longest: 3, days: 5, trainedToday: true });
  });
  it("keeps the streak alive until a full day is missed", () => {
    expect(streaks(["2026-12-07", "2026-12-08"], "2026-12-09").current).toBe(2);
    expect(streaks(["2026-12-07", "2026-12-08"], "2026-12-10").current).toBe(0);
  });
  it("handles month and year boundaries and duplicates", () => {
    expect(streaks(["2026-12-31", "2027-01-01", "2027-01-01", "2026-12-30"], "2027-01-01")).toMatchObject({ current: 3, longest: 3, days: 3 });
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("is empty for no training", () => {
    expect(streaks([], "2026-12-09")).toEqual({ current: 0, longest: 0, days: 0, trainedToday: false });
  });
});

describe("personal bests and series", () => {
  const recs: Rec[] = [
    { kind: "reaction", score: 260, at: at("2026-12-01") },
    { kind: "reaction", score: 240, at: at("2026-12-02") },
    { kind: "reaction", score: 300, at: at("2026-12-03") },
    { kind: "aim", score: 900, at: at("2026-12-08") },
    { kind: "callouts", score: 8, at: at("2026-12-09"), detail: { map: "mirage", asked: 10, bestStreak: 5 } },
  ];
  it("uses lower-is-better for reaction and records the previous best", () => {
    const pb = personalBests(recs);
    expect(pb.find((p) => p.kind === "reaction")).toMatchObject({ best: 240, previousBest: 260, sessions: 3, at: "2026-12-02" });
    expect(pb.find((p) => p.kind === "aim")).toMatchObject({ best: 900, previousBest: null });
  });
  it("buckets sessions by ISO week (Monday, UTC) and month", () => {
    expect(weekStart("2026-12-09T23:59:00Z")).toBe("2026-12-07");
    expect(weekStart("2026-12-07T00:00:00Z")).toBe("2026-12-07");
    expect(weekStart("2026-12-06T23:59:00Z")).toBe("2026-11-30");
    const w = weeklySeries(recs, "2026-12-09", 3);
    expect(w.map((b) => [b.key, b.count])).toEqual([["2026-11-23", 0], ["2026-11-30", 3], ["2026-12-07", 2]]);
    const m = monthlySeries(recs, "2026-12-09", 2);
    expect(m.map((b) => [b.key, b.count])).toEqual([["2026-11", 0], ["2026-12", 5]]);
  });
  it("tracks the weekly goal and total callouts answered", () => {
    expect(weeklyGoalProgress(recs, "2026-12-09", 4)).toEqual({ done: 2, goal: 4, pct: 50 });
    expect(weeklyGoalProgress(recs, "2026-12-09", 0).goal).toBe(1);
    expect(calloutsAnswered(recs)).toBe(10);
  });
});
