import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LINEUPS, SNAPSHOT_COMMIT, quizMaps } from "@/content/lineups";
import { GRENADE_TYPES, LINEUP_MAPS } from "@/content/lineups/types";
import { mulberry32 } from "@/tools/practice/rng";
import { buildLineupQuiz, filterLineups, project, projection } from "@/tools/training/lineups.logic";

describe("vendored lineup snapshot", () => {
  it("is a real, attributed snapshot with complete rows", () => {
    expect(SNAPSHOT_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    expect(readFileSync("src/content/lineups/LICENSE-cs2-annotations.txt", "utf8")).toMatch(/MIT License[\s\S]*Rene Rebsdorf/);
    expect(LINEUPS.length).toBeGreaterThan(300);
    expect(new Set(LINEUPS.map((l) => l.id)).size).toBe(LINEUPS.length);
    for (const l of LINEUPS) {
      expect(LINEUP_MAPS).toContain(l.map);
      expect(GRENADE_TYPES).toContain(l.type);
      expect(l.name.length).toBeGreaterThan(0);
      expect(`${l.name}${l.standNote}${l.aimNote}`).not.toMatch(/[<>]/);
      expect(l.stand).toHaveLength(3);
      expect(l.land).toHaveLength(3);
      expect(l.aim).toHaveLength(2);
      expect([...l.stand, ...l.land, ...l.aim].every(Number.isFinite)).toBe(true);
    }
  });
});

describe("lineup finder and quiz", () => {
  it("filters by map, type, jump flag and every search word", () => {
    const smokes = filterLineups(LINEUPS, { map: "mirage", type: "smoke" });
    expect(smokes.length).toBeGreaterThan(0);
    expect(smokes.every((l) => l.map === "mirage" && l.type === "smoke")).toBe(true);
    expect(filterLineups(LINEUPS, { map: "mirage", jump: "jump" }).every((l) => l.jump)).toBe(true);
    const w = filterLineups(LINEUPS, { map: "mirage", q: "WINDOW smoke" });
    expect(w.length).toBeGreaterThan(0);
    expect(w.every((l) => /window/i.test(l.name + l.standNote + l.aimNote))).toBe(true);
    expect(filterLineups(LINEUPS, { q: "zzzz-no-such-lineup" })).toEqual([]);
  });
  it("projects coordinates inside the plot with north up", () => {
    const pool = LINEUPS.filter((l) => l.map === "dust2");
    const p = projection(pool, 600, 600, 24);
    for (const l of pool) for (const pt of [l.stand, l.land]) {
      const q = project(p, pt);
      expect(q.x).toBeGreaterThanOrEqual(23.9); expect(q.x).toBeLessThanOrEqual(576.1);
      expect(q.y).toBeGreaterThanOrEqual(23.9); expect(q.y).toBeLessThanOrEqual(576.1);
    }
    const [a, b] = [{ ...pool[0], stand: [0, 0, 0] }, { ...pool[0], stand: [0, 100, 0] }];
    expect(project(p, b.stand).y).toBeLessThan(project(p, a.stand).y);
  });
  it("builds quizzes with four distinct names, the right answer included, no lineup repeated", () => {
    for (const type of ["smoke", "flash"] as const) {
      for (const m of quizMaps(type)) {
        const pool = filterLineups(LINEUPS, { map: m, type });
        const quiz = buildLineupQuiz(pool, 10, mulberry32(3));
        expect(new Set(quiz.map((q) => q.lineupId)).size).toBe(quiz.length);
        for (const q of quiz) {
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
          expect(q.options).toContain(q.answer);
        }
      }
    }
    expect(quizMaps("flash")).not.toContain("mirage"); // only 3 flashes in the snapshot
  });
});
