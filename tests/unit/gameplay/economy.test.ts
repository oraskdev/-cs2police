import { describe, expect, it } from "vitest";
import { ECON, KILL_REWARDS } from "@/tools/gameplay/economy.data";
import { endingsFor, lossBonus, moneyAfter, nextLossLevel, sideForRound, simulateMatch, teamAward, type RoundInput } from "@/tools/gameplay/economy.logic";

describe("loss bonus ladder", () => {
  it("pays $1400 to $3400 in $500 steps and caps", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(lossBonus)).toEqual([1400, 1900, 2400, 2900, 3400, 3400, 3400]);
    expect(lossBonus(-3)).toBe(1400);
  });
  it("moves one step per round and stays within 0-4", () => {
    expect(nextLossLevel(1, false)).toBe(2);
    expect(nextLossLevel(4, false)).toBe(4);
    expect(nextLossLevel(1, true)).toBe(0);
    expect(nextLossLevel(0, true)).toBe(0);
    expect(nextLossLevel(4, true)).toBe(3);
  });
});

describe("team awards", () => {
  it("T side", () => {
    expect(teamAward("T", "t_elimination", 1).amount).toBe(3250);
    expect(teamAward("T", "t_bomb", 1).amount).toBe(3500);
    expect(teamAward("T", "ct_elimination", 1).amount).toBe(1900);
    expect(teamAward("T", "ct_defuse", 1).amount).toBe(2500); // 1900 + 600
    const time = teamAward("T", "ct_time", 2);
    expect(time.amount).toBe(2400);
    expect(time.survivorAmount).toBe(0);
  });
  it("CT side, including $50 per Terrorist eliminated win or lose", () => {
    expect(teamAward("CT", "ct_elimination", 1, 5).amount).toBe(3500); // 3250 + 250
    expect(teamAward("CT", "ct_defuse", 1, 0).amount).toBe(3500);
    expect(teamAward("CT", "ct_defuse", 1, 4).amount).toBe(3700);
    expect(teamAward("CT", "ct_time", 1, 2).amount).toBe(3350);
    expect(teamAward("CT", "t_bomb", 0, 3).amount).toBe(1550); // 1400 + 150
    expect(teamAward("CT", "t_elimination", 4, 99).amount).toBe(3650); // kills clamp to 5
    expect(teamAward("CT", "t_bomb", 0, 3).maths).toContain("3 x $50");
  });
  it("kills never change the T award", () => {
    expect(teamAward("T", "ct_elimination", 0, 5).amount).toBe(1400);
  });
});

describe("simulateMatch", () => {
  const lose = (n: number, ending: RoundInput["ending"] = "ct_elimination"): RoundInput[] => Array.from({ length: n }, () => ({ ending }));

  it("starts each half at loss level 1, so a lost pistol pays $1900", () => {
    const m = simulateMatch("T", []);
    expect(m.nextRound).toBe(1);
    expect(m.nextIsHalfStart).toBe(true);
    expect(m.usLossLevel).toBe(1);
    expect(m.nextIfLoss).toBe(1900);
    expect(simulateMatch("T", lose(1)).rows[0].us.amount).toBe(1900);
  });
  it("climbs to the $3400 cap on a losing streak", () => {
    const m = simulateMatch("T", lose(5));
    expect(m.rows.map((r) => r.us.amount)).toEqual([1900, 2400, 2900, 3400, 3400]);
    expect(m.rows.map((r) => r.them.amount)).toEqual([3250, 3250, 3250, 3250, 3250]);
    expect(m.themLossLevel).toBe(0);
  });
  it("a win steps the bonus down by one instead of resetting it", () => {
    const m = simulateMatch("T", [...lose(3), { ending: "t_bomb" }, ...lose(1)]);
    expect(m.rows[3].us.amount).toBe(3500);
    expect(m.rows[3].usLossLevelAfter).toBe(3);
    expect(m.rows[4].us.amount).toBe(2900);
    expect(m.rows[4].them.amount).toBe(3250);
  });
  it("winning the pistol then losing pays $1400", () => {
    const m = simulateMatch("CT", [{ ending: "ct_elimination", tKilled: 5 }, { ending: "t_bomb", tKilled: 0 }]);
    expect(m.rows[0].us.amount).toBe(3500);
    expect(m.rows[1].us.amount).toBe(1400);
    expect(m.rows[1].them.amount).toBe(3500);
  });
  it("swaps sides and resets loss levels after round 12", () => {
    expect(sideForRound("T", 12)).toBe("T");
    expect(sideForRound("T", 13)).toBe("CT");
    const m = simulateMatch("T", lose(12));
    expect(m.scoreThem).toBe(12);
    expect(m.nextRound).toBe(13);
    expect(m.nextSide).toBe("CT");
    expect(m.nextIsHalfStart).toBe(true);
    expect(m.usLossLevel).toBe(1);
    expect(m.themLossLevel).toBe(1);
    const m2 = simulateMatch("T", [...lose(12), { ending: "t_elimination" }]);
    expect(m2.rows[12].usSide).toBe("CT");
    expect(m2.rows[12].usWon).toBe(false);
    expect(m2.rows[12].us.amount).toBe(1900);
  });
  it("ends at 13 rounds won and ignores later input", () => {
    const m = simulateMatch("CT", [...lose(12, "ct_time"), ...lose(5, "t_bomb")]);
    expect(m.rows).toHaveLength(13);
    expect(m.scoreUs).toBe(13);
    expect(m.finished).toBe(true);
    expect(m.result).toBe("win");
    expect(m.nextRound).toBeNull();
  });
  it("reports a 12-12 draw after 24 rounds", () => {
    const m = simulateMatch("T", [...lose(12, "t_bomb"), ...lose(12, "t_bomb"), ...lose(3)]);
    expect(m.rows).toHaveLength(24);
    expect([m.scoreUs, m.scoreThem]).toEqual([12, 12]);
    expect(m.result).toBe("draw");
  });
});

describe("helpers", () => {
  it("caps money at $16,000", () => {
    expect(moneyAfter(14000, 3500)).toBe(16000);
    expect(moneyAfter(150, 1900)).toBe(2050);
    expect(moneyAfter(NaN, 1900)).toBe(1900);
  });
  it("offers only endings that exist for each side", () => {
    expect(endingsFor("T").filter((e) => e.won).map((e) => e.ending)).toEqual(["t_elimination", "t_bomb"]);
    expect(endingsFor("CT").filter((e) => e.won).map((e) => e.ending)).toEqual(["ct_elimination", "ct_defuse", "ct_time"]);
  });
  it("keeps the verified constants", () => {
    expect(ECON.plantedButDefused).toBe(600);
    expect(ECON.ctTeamAwardPerKill).toBe(50);
    expect(ECON.maxRounds).toBe(24);
    const by = (w: string) => KILL_REWARDS.find((k) => k.weapons.includes(w))!.reward;
    expect([by("Any knife"), by("AWP"), by("XM1014"), by("P90"), by("MAC-10"), by("Zeus"), by("CZ75"), by("Nova")]).toEqual([1500, 100, 600, 300, 600, 100, 300, 900]);
  });
});
