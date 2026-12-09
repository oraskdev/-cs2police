import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, earnedAchievements } from "@/lib/training/achievements";
import { addDays, type Rec } from "@/lib/training/stats";

const r = (day: string, kind: Rec["kind"] = "reaction", score = 250, detail?: unknown): Rec => ({ kind, score, at: `${day}T12:00:00.000Z`, detail });

describe("achievement rules", () => {
  it("only rewards practice: no key or text mentions reports, lookups or players", () => {
    for (const a of ACHIEVEMENTS) expect(`${a.key} ${a.title} ${a.description}`).not.toMatch(/report|lookup|target|ban|cheat|watch/i);
  });
  it("first session", () => {
    expect(earnedAchievements([])).toEqual([]);
    expect(earnedAchievements([r("2026-12-09")], { today: "2026-12-09" })).toEqual(["first_session"]);
  });
  it("3, 7 and 30 day streaks use the longest run, even if broken since", () => {
    const days = (n: number, from = "2026-10-01") => Array.from({ length: n }, (_, i) => r(addDays(from, i), "aim", 100));
    expect(earnedAchievements(days(3), { today: "2026-12-09" })).toContain("streak_3");
    expect(earnedAchievements(days(6), { today: "2026-12-09" })).not.toContain("streak_7");
    expect(earnedAchievements(days(7), { today: "2026-12-09" })).toContain("streak_7");
    const got = earnedAchievements(days(30), { today: "2026-12-09" });
    expect(got).toEqual(expect.arrayContaining(["streak_3", "streak_7", "streak_30"]));
  });
  it("personal best improvement needs an earlier best to beat", () => {
    expect(earnedAchievements([r("2026-12-01", "reaction", 250), r("2026-12-02", "reaction", 260)])).not.toContain("personal_best");
    expect(earnedAchievements([r("2026-12-01", "reaction", 250), r("2026-12-02", "reaction", 240)])).toContain("personal_best");
    expect(earnedAchievements([r("2026-12-01", "aim", 900), r("2026-12-02", "aim", 950)])).toContain("personal_best");
  });
  it("100 callouts answered, counted across quizzes", () => {
    const q = (n: number) => r("2026-12-01", "callouts", 5, { map: "mirage", asked: n, bestStreak: 2 });
    expect(earnedAchievements([q(40), q(50)])).not.toContain("callouts_100");
    expect(earnedAchievements([q(40), q(50), q(10)])).toContain("callouts_100");
  });
  it("first saved config comes only from the read-only account check", () => {
    expect(earnedAchievements([r("2026-12-01")], { hasSavedConfig: true })).toContain("first_config");
    expect(earnedAchievements([r("2026-12-01")], { hasSavedConfig: false })).not.toContain("first_config");
  });
});
