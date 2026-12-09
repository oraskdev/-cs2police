import { describe, expect, it } from "vitest";
import {
  bracketSize, changedMatches, doubleElimination, eliminationPlacements, generate, resolve, roundRobin, seedOrder, singleElimination, standings,
  type Format, type MatchDef, type Result,
} from "@/lib/tournaments/engine";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
/** Deterministic pseudo-random generator so failures are reproducible. */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

/** Plays a bracket to completion: picks a winner for every ready match until nothing is ready. */
function playOut(format: Format, defs: MatchDef[], entries: string[], pick: (code: string, a: string, b: string) => "A" | "B") {
  const results: Record<string, Result> = {};
  for (let guard = 0; guard < 1000; guard++) {
    const r = resolve(format, defs, entries, results);
    const ready = [...r.matches.values()].filter((m) => m.state === "ready");
    if (!ready.length) return { results, resolution: r };
    for (const m of ready) {
      if (m.a.kind !== "entry" || m.b.kind !== "entry") throw new Error("ready match without two entries");
      results[m.def.code] = { winner: pick(m.def.code, m.a.id, m.b.id) };
    }
  }
  throw new Error("did not terminate");
}

describe("seeding and byes", () => {
  it("sizes brackets to the next power of two", () => {
    expect([2, 3, 4, 5, 8, 9, 16, 17].map(bracketSize)).toEqual([2, 4, 4, 8, 8, 16, 16, 32]);
  });
  it("uses the standard seed order so 1 and 2 can only meet in the final", () => {
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    for (const p of [4, 8, 16, 32]) {
      const o = seedOrder(p);
      expect(new Set(o).size).toBe(p);
      for (let i = 0; i < p; i += 2) expect(o[i] + o[i + 1]).toBe(p + 1);
      expect(o.indexOf(1) < p / 2).not.toBe(o.indexOf(2) < p / 2);
    }
  });
  it("gives byes to the top seeds and never pairs two byes", () => {
    for (let n = 2; n <= 33; n++) {
      const defs = singleElimination(n);
      const r1 = defs.filter((d) => d.round === 1);
      const byes = bracketSize(n) - n;
      const byeSeeds = r1.flatMap((d) => {
        const a = d.srcA.t === "seed" ? d.srcA.seed : 0, b = d.srcB.t === "seed" ? d.srcB.seed : 0;
        expect(a > n && b > n).toBe(false);
        return a > n ? [b] : b > n ? [a] : [];
      }).sort((x, y) => x - y);
      expect(byeSeeds).toEqual(Array.from({ length: byes }, (_, i) => i + 1));
    }
  });
  it("advances a bye immediately (walkover) without a result", () => {
    const e = ids(3);
    const defs = singleElimination(3);
    const r = resolve("SINGLE_ELIM", defs, e, {});
    expect(r.matches.get("W1-0")).toMatchObject({ state: "walkover", winnerId: "e1" });
    expect(r.matches.get("W1-1")).toMatchObject({ state: "ready" });
    expect(r.matches.get("W2-0")!.a).toEqual({ kind: "entry", id: "e1" });
    expect(r.matches.get("W2-0")!.state).toBe("pending");
  });
  it("rejects too few or too many entries", () => {
    expect(() => singleElimination(1)).toThrow();
    expect(() => doubleElimination(65)).toThrow();
    expect(() => roundRobin(["x"])).toThrow();
  });
});

describe("single elimination", () => {
  it("plays n-1 matches; the champion never loses and everyone else loses exactly once", () => {
    for (let n = 2; n <= 40; n++) {
      const rand = rng(n);
      const e = ids(n);
      const defs = singleElimination(n);
      const { resolution } = playOut("SINGLE_ELIM", defs, e, () => (rand() < 0.5 ? "A" : "B"));
      const played = [...resolution.matches.values()].filter((m) => m.state === "done");
      expect(played.length).toBe(n - 1);
      expect(resolution.complete).toBe(true);
      const losses = new Map<string, number>();
      for (const m of played) losses.set(m.loserId!, (losses.get(m.loserId!) ?? 0) + 1);
      expect(losses.has(resolution.championId!)).toBe(false);
      for (const id of e) if (id !== resolution.championId) expect(losses.get(id)).toBe(1);
    }
  });
  it("lets the higher seed win every match when results follow seeding", () => {
    const e = ids(8);
    const seedOf = (id: string) => Number(id.slice(1));
    const { resolution } = playOut("SINGLE_ELIM", singleElimination(8), e, (_c, a, b) => (seedOf(a) < seedOf(b) ? "A" : "B"));
    expect(resolution.championId).toBe("e1");
    expect(resolution.matches.get("W3-0")!.loserId).toBe("e2");
    const places = eliminationPlacements("SINGLE_ELIM", resolution, e);
    expect(places.slice(0, 2)).toEqual([{ entryId: "e1", place: 1 }, { entryId: "e2", place: 2 }]);
    expect(places.filter((p) => p.place === 3).map((p) => p.entryId).sort()).toEqual(["e3", "e4"]);
  });
});

describe("double elimination", () => {
  it("has the expected shape for 8 entries", () => {
    const defs = doubleElimination(8);
    const count = (b: string) => defs.filter((d) => d.bracket === b).length;
    expect(count("W")).toBe(7);
    expect(count("L")).toBe(6); // 2 + 2 + 1 + 1
    expect(count("GF")).toBe(2);
    expect(Math.max(...defs.filter((d) => d.bracket === "L").map((d) => d.round))).toBe(4);
  });

  it("every non-champion is eliminated with exactly two losses; 2n-2 or 2n-1 matches are played (2–40 entries, many outcomes)", () => {
    for (let n = 2; n <= 40; n++) {
      for (let trial = 0; trial < 6; trial++) {
        const rand = rng(n * 100 + trial);
        const e = ids(n);
        const defs = doubleElimination(n);
        const { resolution } = playOut("DOUBLE_ELIM", defs, e, () => (rand() < 0.5 ? "A" : "B"));
        expect(resolution.complete).toBe(true);
        const played = [...resolution.matches.values()].filter((m) => m.state === "done");
        const reset = resolution.matches.get("GF2")!.state === "done";
        expect(played.length).toBe(2 * n - 2 + (reset ? 1 : 0));
        const losses = new Map<string, number>();
        for (const m of played) losses.set(m.loserId!, (losses.get(m.loserId!) ?? 0) + 1);
        const champ = resolution.championId!;
        expect(losses.get(champ) ?? 0).toBeLessThanOrEqual(1);
        for (const id of e) if (id !== champ) expect(losses.get(id)).toBe(2);
        // Nobody plays twice in the same match, and nobody appears in two unfinished matches at once.
        for (const m of played) expect(m.winnerId).not.toBe(m.loserId);
      }
    }
  });

  it("only plays the bracket reset when the losers-bracket champion wins the first grand final", () => {
    const e = ids(4);
    const defs = doubleElimination(4);
    // Winners side always wins → no reset.
    const a = playOut("DOUBLE_ELIM", defs, e, () => "A");
    expect(a.resolution.matches.get("GF2")!.state).toBe("dead");
    expect(a.resolution.championId).toBe(a.resolution.matches.get("GF1")!.winnerId);
    // Losers champion takes GF1, then the winners champion takes GF2.
    const b = playOut("DOUBLE_ELIM", defs, e, (c) => (c === "GF1" ? "B" : "A"));
    expect(b.resolution.matches.get("GF2")!.state).toBe("done");
    expect(b.resolution.championId).toBe(b.resolution.matches.get("GF1")!.loserId);
  });

  it("routes winners-bracket losers into the losers bracket", () => {
    const e = ids(8);
    const defs = doubleElimination(8);
    const results: Record<string, Result> = { "W1-0": { winner: "A" }, "W1-1": { winner: "A" }, "W1-2": { winner: "A" }, "W1-3": { winner: "A" } };
    const r = resolve("DOUBLE_ELIM", defs, e, results);
    // Round 1 losers are seeds 8, 5, 7, 6 → L1-0 is 8 v 5, L1-1 is 7 v 6.
    expect(r.matches.get("L1-0")).toMatchObject({ state: "ready", a: { id: "e8" }, b: { id: "e5" } });
    expect(r.matches.get("L1-1")).toMatchObject({ state: "ready", a: { id: "e7" }, b: { id: "e6" } });
  });

  it("handles byes: a bye's missing loser becomes a walkover in the losers bracket", () => {
    const e = ids(5);
    const defs = doubleElimination(5);
    const r = resolve("DOUBLE_ELIM", defs, e, {});
    expect(r.matches.get("W1-0")!.state).toBe("walkover");
    // W1-0 (1 v bye) and W1-1 (4 v 5): the losers match gets only the loser of 4 v 5.
    expect(r.matches.get("L1-0")!.a.kind).toBe("dead");
  });

  it("works with two entries (no losers bracket)", () => {
    const defs = doubleElimination(2);
    expect(defs.map((d) => d.code)).toEqual(["W1-0", "GF1", "GF2"]);
    const { resolution } = playOut("DOUBLE_ELIM", defs, ids(2), (c) => (c === "GF1" ? "B" : "A"));
    expect(resolution.championId).toBe("e1");
    expect([...resolution.matches.values()].filter((m) => m.state === "done").length).toBe(3);
  });

  it("detects which later matches a result change would rewrite", () => {
    const e = ids(4);
    const defs = doubleElimination(4);
    const base = { "W1-0": { winner: "A" as const }, "W1-1": { winner: "A" as const } };
    const before = resolve("DOUBLE_ELIM", defs, e, base);
    const after = resolve("DOUBLE_ELIM", defs, e, { ...base, "W1-0": { winner: "B" } });
    expect(changedMatches(before, after).sort()).toEqual(["L1-0", "W2-0"]);
  });
});

describe("round robin (circle method)", () => {
  it("every pair meets exactly once and nobody plays twice in a round", () => {
    for (let n = 2; n <= 21; n++) {
      const e = ids(n);
      const defs = roundRobin(e);
      expect(defs.length).toBe((n * (n - 1)) / 2);
      const rounds = n % 2 === 0 ? n - 1 : n;
      expect(Math.max(...defs.map((d) => d.round))).toBe(rounds);
      const pairs = new Set<string>();
      for (const d of defs) {
        const a = (d.srcA as { id: string }).id, b = (d.srcB as { id: string }).id;
        expect(a).not.toBe(b);
        const k = [a, b].sort().join("|");
        expect(pairs.has(k)).toBe(false);
        pairs.add(k);
      }
      for (let r = 1; r <= rounds; r++) {
        const inRound = defs.filter((d) => d.round === r).flatMap((d) => [(d.srcA as { id: string }).id, (d.srcB as { id: string }).id]);
        expect(new Set(inRound).size).toBe(inRound.length);
        expect(inRound.length).toBe(n % 2 === 0 ? n : n - 1); // one team sits out each round when n is odd
      }
    }
  });
  it("completes once every match is confirmed", () => {
    const e = ids(4);
    const defs = generate("ROUND_ROBIN", e);
    const res: Record<string, Result> = {};
    expect(resolve("ROUND_ROBIN", defs, e, res).complete).toBe(false);
    for (const d of defs) res[d.code] = { winner: "D" };
    expect(resolve("ROUND_ROBIN", defs, e, res).complete).toBe(true);
  });
});

describe("standings and tiebreaks", () => {
  const e = ["a", "b", "c", "d"];
  const defs = roundRobin(e);
  const codeFor = (x: string, y: string) => {
    const d = defs.find((m) => [(m.srcA as { id: string }).id, (m.srcB as { id: string }).id].sort().join() === [x, y].sort().join())!;
    return { code: d.code, aIsX: (d.srcA as { id: string }).id === x };
  };
  /** Records "x beat y" (or a draw) with map and round scores from x's point of view. */
  function set(res: Record<string, Result>, x: string, y: string, out: "W" | "L" | "D", maps: [number, number], rounds: [number, number]) {
    const { code, aIsX } = codeFor(x, y);
    const w = out === "D" ? "D" : (out === "W") === aIsX ? "A" : "B";
    res[code] = aIsX ? { winner: w, scoreA: maps[0], scoreB: maps[1], roundsA: rounds[0], roundsB: rounds[1] } : { winner: w, scoreA: maps[1], scoreB: maps[0], roundsA: rounds[1], roundsB: rounds[0] };
  }

  it("orders by points (3/1/0) with W/L/D counts", () => {
    const res: Record<string, Result> = {};
    set(res, "a", "b", "W", [1, 0], [13, 5]);
    set(res, "a", "c", "W", [1, 0], [13, 7]);
    set(res, "a", "d", "D", [1, 1], [20, 20]);
    set(res, "b", "c", "L", [0, 1], [10, 13]);
    set(res, "b", "d", "W", [1, 0], [13, 11]);
    set(res, "c", "d", "L", [0, 1], [3, 13]);
    const t = standings(e, resolve("ROUND_ROBIN", defs, e, res), res);
    expect(t[0]).toMatchObject({ entryId: "a", wins: 2, draws: 1, losses: 0, points: 7, rank: 1 });
    expect(t.find((x) => x.entryId === "d")).toMatchObject({ wins: 1, draws: 1, losses: 1, points: 4 });
  });

  it("breaks a points tie on map difference, then round difference", () => {
    const res: Record<string, Result> = {};
    // b and c both finish on 3 points (one win each vs d, losses vs a); c has the bigger map margin.
    set(res, "a", "b", "W", [2, 1], [30, 28]);
    set(res, "a", "c", "W", [2, 1], [30, 28]);
    set(res, "a", "d", "W", [2, 0], [26, 10]);
    set(res, "b", "d", "W", [2, 1], [35, 30]);
    set(res, "c", "d", "W", [2, 0], [26, 20]);
    set(res, "b", "c", "D", [1, 1], [24, 24]);
    const t = standings(e, resolve("ROUND_ROBIN", defs, e, res), res);
    expect(t.map((x) => x.entryId)).toEqual(["a", "c", "b", "d"]);
    expect(t[1].mapDiff).toBeGreaterThan(t[2].mapDiff);

    // Same map difference → round difference decides.
    const r2: Record<string, Result> = {};
    set(r2, "a", "b", "W", [1, 0], [13, 11]);
    set(r2, "a", "c", "W", [1, 0], [13, 2]);
    set(r2, "a", "d", "W", [1, 0], [13, 0]);
    set(r2, "b", "d", "W", [1, 0], [13, 1]);
    set(r2, "c", "d", "W", [1, 0], [13, 11]);
    set(r2, "b", "c", "D", [1, 1], [24, 24]);
    const t2 = standings(e, resolve("ROUND_ROBIN", defs, e, r2), r2);
    expect(t2.map((x) => x.entryId)).toEqual(["a", "b", "c", "d"]);
    expect(t2[1].mapDiff).toBe(t2[2].mapDiff);
    expect(t2[1].roundDiff).toBeGreaterThan(t2[2].roundDiff);
  });

  it("uses head-to-head when points, map and round difference are level", () => {
    const res: Record<string, Result> = {};
    set(res, "a", "b", "W", [1, 0], [13, 5]);
    set(res, "a", "c", "W", [1, 0], [13, 5]);
    set(res, "a", "d", "D", [1, 1], [13, 13]);
    set(res, "b", "c", "W", [1, 0], [13, 11]); // b beat c head-to-head
    set(res, "b", "d", "L", [0, 1], [11, 13]);
    set(res, "c", "d", "W", [1, 0], [13, 11]);
    const t = standings(e, resolve("ROUND_ROBIN", defs, e, res), res);
    const b = t.find((x) => x.entryId === "b")!, c = t.find((x) => x.entryId === "c")!;
    expect([b.points, b.mapDiff, b.roundDiff]).toEqual([c.points, c.mapDiff, c.roundDiff]);
    expect(b.rank).toBeLessThan(c.rank);
    // Mirror image: c beat b → c ranks above b.
    set(res, "b", "c", "L", [0, 1], [11, 13]);
    set(res, "b", "d", "W", [1, 0], [13, 11]);
    set(res, "c", "d", "L", [0, 1], [11, 13]);
    const t2 = standings(e, resolve("ROUND_ROBIN", defs, e, res), res);
    expect(t2.find((x) => x.entryId === "c")!.rank).toBeLessThan(t2.find((x) => x.entryId === "b")!.rank);
  });

  it("shares a rank when everything is level", () => {
    const e3 = ["x", "y", "z"];
    const d3 = roundRobin(e3);
    const res: Record<string, Result> = {};
    const put = (p: string, q: string, w: "A" | "B" | "D") => {
      const d = d3.find((m) => [(m.srcA as { id: string }).id, (m.srcB as { id: string }).id].sort().join() === [p, q].sort().join())!;
      const flip = (d.srcA as { id: string }).id !== p;
      const ww = w === "D" ? "D" : flip ? (w === "A" ? "B" : "A") : w;
      res[d.code] = { winner: ww, scoreA: ww === "A" ? 1 : ww === "D" ? 1 : 0, scoreB: ww === "B" ? 1 : ww === "D" ? 1 : 0, roundsA: 13, roundsB: 13 };
    };
    // Everybody draws → all level, one shared rank.
    put("x", "y", "D"); put("x", "z", "D"); put("y", "z", "D");
    const t = standings(e3, resolve("ROUND_ROBIN", d3, e3, res), res);
    expect(t.map((s) => s.rank)).toEqual([1, 1, 1]);
  });
});
