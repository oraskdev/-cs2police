import { describe, expect, it } from "vitest";
import { rankBoard, type BoardRow } from "@/lib/training/leaderboard";

const row = (id: string, userId: string, score: number, o: Partial<BoardRow> = {}): BoardRow => ({
  id, userId, score, detail: {}, createdAt: new Date(`2026-12-08T10:00:0${id.length % 10}Z`), hiddenAt: null, optedIn: true, name: `p-${userId}`, ...o,
});

describe("leaderboard ranking", () => {
  it("excludes users who have not opted in and staff-hidden entries", () => {
    const e = rankBoard("reaction", [row("a", "u1", 200, { optedIn: false }), row("b", "u2", 250), row("c", "u3", 180, { hiddenAt: new Date() })]);
    expect(e.map((x) => x.name)).toEqual(["p-u2"]);
  });
  it("keeps each user's best only, lower-is-better for reaction", () => {
    const e = rankBoard("reaction", [row("a", "u1", 260), row("bb", "u1", 230), row("c", "u2", 240)]);
    expect(e.map((x) => [x.rank, x.name, x.score])).toEqual([[1, "p-u1", 230], [2, "p-u2", 240]]);
  });
  it("only compares the board's fixed format and caps at the board size", () => {
    const fmt = { mode: "gridshot", duration: 30, size: "medium", input: "pointer" };
    const rows = [row("a", "u1", 3000, { detail: { ...fmt, mode: "flick" } }), ...Array.from({ length: 60 }, (_, i) => row(`r${i}`, `x${i}`, 1000 + i, { detail: fmt }))];
    const e = rankBoard("aim", rows);
    expect(e).toHaveLength(50);
    expect(e[0].score).toBe(1059);
    expect(e.some((x) => x.name === "p-u1")).toBe(false);
  });
});
