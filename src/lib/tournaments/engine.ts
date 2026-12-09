/**
 * Pure tournament engine: bracket generation (single and double elimination with byes and seeding),
 * round-robin schedules (circle method), result propagation and standings. No database access here.
 *
 * Elimination matches never store their participants: each slot has a source (a seed, or the winner/loser of another
 * match) and `resolve()` derives who plays from the confirmed results. A slot whose source can never produce a player
 * (a bye, or the loser of a walkover) is "dead"; a match with one live and one dead slot is a walkover.
 */

export type Format = "SINGLE_ELIM" | "DOUBLE_ELIM" | "ROUND_ROBIN";
export type Side = "A" | "B";
export type Src =
  | { t: "seed"; seed: number } // 1-based seed; seeds above the entry count are byes
  | { t: "entry"; id: string } // round robin: a fixed entry
  | { t: "win"; code: string }
  | { t: "lose"; code: string };

export type MatchDef = { code: string; bracket: "W" | "L" | "GF" | "RR"; round: number; idx: number; srcA: Src; srcB: Src };
/** Confirmed results only. `winner` "D" (draw) is only valid in round robin. */
export type Result = { winner: Side | "D"; scoreA?: number | null; scoreB?: number | null; roundsA?: number | null; roundsB?: number | null };

export const MAX_ENTRIES = 64;

/** Bracket size: the next power of two (minimum 2). */
export function bracketSize(n: number): number {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

/**
 * Standard seeding order for a bracket of size p: seed 1 meets seed p, 2 meets p-1, and seeds 1 and 2 can only meet
 * in the final. [1, 4, 2, 3] for p = 4; [1, 8, 4, 5, 2, 7, 3, 6] for p = 8.
 */
export function seedOrder(p: number): number[] {
  let order = [1, 2];
  while (order.length < p) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

const code = (b: string, r: number, i: number) => `${b}${r}-${i}`;

/** Winners bracket rounds 1..k for p = 2^k slots. Round 1 pairs seeds in standard order. */
function winnersBracket(p: number): MatchDef[] {
  const order = seedOrder(p);
  const out: MatchDef[] = [];
  const k = Math.log2(p);
  for (let r = 1; r <= k; r++) {
    const n = p / 2 ** r;
    for (let i = 0; i < n; i++) {
      out.push(r === 1
        ? { code: code("W", 1, i), bracket: "W", round: 1, idx: i, srcA: { t: "seed", seed: order[2 * i] }, srcB: { t: "seed", seed: order[2 * i + 1] } }
        : { code: code("W", r, i), bracket: "W", round: r, idx: i, srcA: { t: "win", code: code("W", r - 1, 2 * i) }, srcB: { t: "win", code: code("W", r - 1, 2 * i + 1) } });
    }
  }
  return out;
}

export function singleElimination(entryCount: number): MatchDef[] {
  if (entryCount < 2 || entryCount > MAX_ENTRIES) throw new Error(`An elimination bracket needs 2–${MAX_ENTRIES} entries.`);
  return winnersBracket(bracketSize(entryCount));
}

/**
 * Double elimination for p = 2^k slots.
 * Losers bracket (k ≥ 2) has 2(k−1) rounds: odd rounds pair survivors (round 1 pairs winners-bracket round-1 losers),
 * even rounds 2j bring in the losers of winners-bracket round j+1 (in reversed order on alternate rounds, which
 * reduces immediate rematches). The grand final GF1 is winners champion (A) vs losers champion (B); GF2 (bracket reset)
 * is only played if the losers champion wins GF1.
 */
export function doubleElimination(entryCount: number): MatchDef[] {
  if (entryCount < 2 || entryCount > MAX_ENTRIES) throw new Error(`An elimination bracket needs 2–${MAX_ENTRIES} entries.`);
  const p = bracketSize(entryCount);
  const k = Math.log2(p);
  const out = winnersBracket(p);
  const wFinal = code("W", k, 0);
  let lChampion: Src;
  if (k === 1) {
    lChampion = { t: "lose", code: wFinal };
  } else {
    const lr = 2 * (k - 1);
    for (let r = 1; r <= lr; r++) {
      if (r === 1) {
        const n = p / 4;
        for (let i = 0; i < n; i++) out.push({ code: code("L", 1, i), bracket: "L", round: 1, idx: i, srcA: { t: "lose", code: code("W", 1, 2 * i) }, srcB: { t: "lose", code: code("W", 1, 2 * i + 1) } });
      } else if (r % 2 === 0) {
        const j = r / 2; // drop-ins from winners round j+1
        const n = p / 2 ** (j + 1);
        const reverse = j % 2 === 1;
        for (let i = 0; i < n; i++) {
          const from = reverse ? n - 1 - i : i;
          out.push({ code: code("L", r, i), bracket: "L", round: r, idx: i, srcA: { t: "win", code: code("L", r - 1, i) }, srcB: { t: "lose", code: code("W", j + 1, from) } });
        }
      } else {
        const j = (r - 1) / 2;
        const n = p / 2 ** (j + 2);
        for (let i = 0; i < n; i++) out.push({ code: code("L", r, i), bracket: "L", round: r, idx: i, srcA: { t: "win", code: code("L", r - 1, 2 * i) }, srcB: { t: "win", code: code("L", r - 1, 2 * i + 1) } });
      }
    }
    lChampion = { t: "win", code: code("L", lr, 0) };
  }
  out.push({ code: "GF1", bracket: "GF", round: 1, idx: 0, srcA: { t: "win", code: wFinal }, srcB: lChampion });
  out.push({ code: "GF2", bracket: "GF", round: 2, idx: 0, srcA: { t: "win", code: wFinal }, srcB: lChampion });
  return out;
}

/**
 * Round robin by the circle method: entry 0 stays fixed, the others rotate one place each round. With an odd count a
 * phantom "bye" joins and whoever meets it sits out that round. Every pair meets exactly once in n−1 rounds (n even).
 */
export function roundRobin(entryIds: string[]): MatchDef[] {
  if (entryIds.length < 2 || entryIds.length > MAX_ENTRIES) throw new Error(`A round robin needs 2–${MAX_ENTRIES} entries.`);
  const list: (string | null)[] = [...entryIds];
  if (list.length % 2 === 1) list.push(null);
  const n = list.length;
  const out: MatchDef[] = [];
  let ring = list.slice(1);
  for (let r = 1; r < n; r++) {
    const row = [list[0], ...ring];
    let idx = 0;
    for (let i = 0; i < n / 2; i++) {
      const a = row[i], b = row[n - 1 - i];
      if (a === null || b === null) continue;
      // Alternate the first-listed side so the fixed entry is not always side A.
      const [x, y] = i === 0 && r % 2 === 0 ? [b, a] : [a, b];
      out.push({ code: code("R", r, idx), bracket: "RR", round: r, idx: idx++, srcA: { t: "entry", id: x }, srcB: { t: "entry", id: y } });
    }
    ring = [ring[ring.length - 1], ...ring.slice(0, -1)];
  }
  return out;
}

export function generate(format: Format, seededEntryIds: string[]): MatchDef[] {
  if (format === "ROUND_ROBIN") return roundRobin(seededEntryIds);
  return format === "DOUBLE_ELIM" ? doubleElimination(seededEntryIds.length) : singleElimination(seededEntryIds.length);
}

/* ───────────────────────────── Resolution ───────────────────────────── */

export type Slot = { kind: "entry"; id: string } | { kind: "pending" } | { kind: "dead" };
export type MatchState = "pending" | "ready" | "done" | "walkover" | "dead";
export type Resolved = { def: MatchDef; a: Slot; b: Slot; state: MatchState; winnerId: string | null; loserId: string | null };
export type Resolution = { matches: Map<string, Resolved>; championId: string | null; complete: boolean };

const DEAD: Slot = { kind: "dead" };
const PENDING: Slot = { kind: "pending" };

/**
 * Derives every match's participants and state from the definitions, the seeded entry ids (index 0 = seed 1)
 * and confirmed results keyed by match code. Results on matches that are not "ready" are ignored.
 */
export function resolve(format: Format, defs: MatchDef[], seededEntryIds: string[], results: Record<string, Result | undefined>): Resolution {
  const byCode = new Map(defs.map((d) => [d.code, d]));
  const memo = new Map<string, Resolved>();

  const slotOf = (src: Src): Slot => {
    if (src.t === "seed") { const id = seededEntryIds[src.seed - 1]; return id ? { kind: "entry", id } : DEAD; }
    if (src.t === "entry") return { kind: "entry", id: src.id };
    const m = get(src.code);
    if (m.state === "dead") return DEAD;
    if (src.t === "win") return m.winnerId ? { kind: "entry", id: m.winnerId } : PENDING;
    if (m.state === "walkover") return DEAD; // nobody lost a walkover
    return m.loserId ? { kind: "entry", id: m.loserId } : PENDING;
  };

  function get(c: string): Resolved {
    const hit = memo.get(c);
    if (hit) return hit;
    const def = byCode.get(c);
    if (!def) throw new Error(`Unknown match ${c}`);
    let a = slotOf(def.srcA), b = slotOf(def.srcB);
    // Bracket reset: GF2 only exists if the losers-bracket champion (side B) won GF1.
    if (def.code === "GF2") {
      const g1 = get("GF1");
      if (g1.state === "walkover" || g1.state === "dead" || (g1.state === "done" && results.GF1?.winner === "A")) { a = DEAD; b = DEAD; }
      else if (g1.state !== "done") { a = a.kind === "dead" ? DEAD : PENDING; b = b.kind === "dead" ? DEAD : PENDING; }
    }
    let r: Resolved;
    if (a.kind === "dead" && b.kind === "dead") r = { def, a, b, state: "dead", winnerId: null, loserId: null };
    else if (a.kind === "entry" && b.kind === "dead") r = { def, a, b, state: "walkover", winnerId: a.id, loserId: null };
    else if (b.kind === "entry" && a.kind === "dead") r = { def, a, b, state: "walkover", winnerId: b.id, loserId: null };
    else if (a.kind === "entry" && b.kind === "entry") {
      const res = results[c];
      const ok = res && (res.winner === "A" || res.winner === "B" || (res.winner === "D" && format === "ROUND_ROBIN"));
      if (ok && res.winner !== "D") r = { def, a, b, state: "done", winnerId: res.winner === "A" ? a.id : b.id, loserId: res.winner === "A" ? b.id : a.id };
      else if (ok) r = { def, a, b, state: "done", winnerId: null, loserId: null };
      else r = { def, a, b, state: "ready", winnerId: null, loserId: null };
    } else r = { def, a, b, state: "pending", winnerId: null, loserId: null };
    memo.set(c, r);
    return r;
  }

  for (const d of defs) get(d.code);

  let championId: string | null = null;
  let complete = false;
  if (format === "ROUND_ROBIN") {
    complete = defs.length > 0 && defs.every((d) => memo.get(d.code)!.state === "done");
  } else if (format === "SINGLE_ELIM") {
    const final = defs.filter((d) => d.bracket === "W").reduce((x, y) => (y.round > x.round ? y : x));
    championId = memo.get(final.code)!.winnerId;
    complete = !!championId;
  } else {
    const g1 = memo.get("GF1")!, g2 = memo.get("GF2")!;
    if (g2.state === "done") championId = g2.winnerId;
    else if (g2.state === "dead" && (g1.state === "done" || g1.state === "walkover")) championId = g1.winnerId;
    complete = !!championId;
  }
  return { matches: memo, championId, complete };
}

/** Codes of matches whose participants differ between two resolutions (used to block result edits that would rewrite later matches). */
export function changedMatches(before: Resolution, after: Resolution): string[] {
  const key = (s: Slot) => (s.kind === "entry" ? s.id : s.kind);
  const out: string[] = [];
  for (const [c, m] of before.matches) {
    const n = after.matches.get(c);
    if (!n || key(m.a) !== key(n.a) || key(m.b) !== key(n.b)) out.push(c);
  }
  return out;
}

/* ───────────────────────────── Standings ───────────────────────────── */

export type Standing = { entryId: string; played: number; wins: number; draws: number; losses: number; points: number; mapsFor: number; mapsAgainst: number; mapDiff: number; roundsFor: number; roundsAgainst: number; roundDiff: number; rank: number };

/**
 * Round-robin standings: 3 points a win, 1 a draw. Ties are broken by map difference, then round difference,
 * then the head-to-head result between exactly the tied entries, then maps won; entries still level share a rank.
 */
export function standings(entryIds: string[], resolution: Resolution, results: Record<string, Result | undefined>): Standing[] {
  const s = new Map<string, Standing>(entryIds.map((id) => [id, { entryId: id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, mapsFor: 0, mapsAgainst: 0, mapDiff: 0, roundsFor: 0, roundsAgainst: 0, roundDiff: 0, rank: 0 }]));
  const h2h = new Map<string, number>(); // "x|y" → points x took from y
  for (const m of resolution.matches.values()) {
    if (m.state !== "done" || m.a.kind !== "entry" || m.b.kind !== "entry") continue;
    const r = results[m.def.code];
    if (!r) continue;
    const A = s.get(m.a.id), B = s.get(m.b.id);
    if (!A || !B) continue;
    A.played++; B.played++;
    const ma = r.scoreA ?? (r.winner === "A" ? 1 : 0), mb = r.scoreB ?? (r.winner === "B" ? 1 : 0);
    A.mapsFor += ma; A.mapsAgainst += mb; B.mapsFor += mb; B.mapsAgainst += ma;
    A.roundsFor += r.roundsA ?? 0; A.roundsAgainst += r.roundsB ?? 0; B.roundsFor += r.roundsB ?? 0; B.roundsAgainst += r.roundsA ?? 0;
    const pa = r.winner === "A" ? 3 : r.winner === "D" ? 1 : 0, pb = r.winner === "B" ? 3 : r.winner === "D" ? 1 : 0;
    if (r.winner === "A") { A.wins++; B.losses++; } else if (r.winner === "B") { B.wins++; A.losses++; } else { A.draws++; B.draws++; }
    A.points += pa; B.points += pb;
    h2h.set(`${m.a.id}|${m.b.id}`, (h2h.get(`${m.a.id}|${m.b.id}`) ?? 0) + pa);
    h2h.set(`${m.b.id}|${m.a.id}`, (h2h.get(`${m.b.id}|${m.a.id}`) ?? 0) + pb);
  }
  const rows = [...s.values()];
  for (const r of rows) { r.mapDiff = r.mapsFor - r.mapsAgainst; r.roundDiff = r.roundsFor - r.roundsAgainst; }
  const primary = (x: Standing, y: Standing) => y.points - x.points || y.mapDiff - x.mapDiff || y.roundDiff - x.roundDiff;
  rows.sort(primary);
  // Head-to-head among each group level on points, map and round difference; entries still level share a rank.
  const out: Standing[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    while (j < rows.length && primary(rows[i], rows[j]) === 0) j++;
    const group = rows.slice(i, j);
    const hp = new Map(group.map((x) => [x, group.reduce((n, o) => n + (o === x ? 0 : h2h.get(`${x.entryId}|${o.entryId}`) ?? 0), 0)]));
    group.sort((x, y) => hp.get(y)! - hp.get(x)! || y.mapsFor - x.mapsFor);
    group.forEach((x, g) => {
      const prev = group[g - 1];
      x.rank = prev && hp.get(prev) === hp.get(x) && prev.mapsFor === x.mapsFor ? prev.rank : i + g + 1;
    });
    out.push(...group);
    i = j;
  }
  return out;
}

/** Final placements for an elimination bracket: champion first, then by the round in which each entry was knocked out. */
export function eliminationPlacements(format: Format, resolution: Resolution, entryIds: string[]): { entryId: string; place: number }[] {
  if (format === "ROUND_ROBIN") return [];
  const outAt = new Map<string, number>(); // larger = later
  const order = (m: Resolved) => (m.def.bracket === "GF" ? 1000 + m.def.round : m.def.bracket === "L" ? 2 * m.def.round + 1 : 2 * m.def.round);
  for (const m of resolution.matches.values()) {
    if (m.state !== "done" || !m.loserId) continue;
    const eliminated = format === "SINGLE_ELIM" || m.def.bracket !== "W";
    if (eliminated) outAt.set(m.loserId, Math.max(outAt.get(m.loserId) ?? 0, order(m)));
  }
  const ranked = entryIds.filter((id) => id === resolution.championId || outAt.has(id)).sort((x, y) => (x === resolution.championId ? -1 : y === resolution.championId ? 1 : (outAt.get(y) ?? 0) - (outAt.get(x) ?? 0)));
  const res: { entryId: string; place: number }[] = [];
  ranked.forEach((id, i) => {
    const prev = ranked[i - 1];
    const same = i > 0 && prev !== resolution.championId && id !== resolution.championId && outAt.get(prev) === outAt.get(id);
    res.push({ entryId: id, place: same ? res[i - 1].place : i + 1 });
  });
  return res;
}
