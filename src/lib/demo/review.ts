import type { DemoResult, KillRow } from "./analyze";

type Sample = { shots: KillRow[]; events: KillRow[]; features: number[] };
const unusual = (k: KillRow) => k.wallbang || k.throughSmoke || k.attackerBlind;

// Unsupervised k-nearest-neighbour outlier detection fitted to this match.
// Use only excess rates for attribution, and shrink small samples toward zero.
// These are review thresholds, not calibrated probabilities of cheating.
export function reviewPlayers(result: DemoResult) {
  const samples = result.players.map((p): Sample | null => {
    if (p.roundsPlayed < 10 || result.players.some(q => q !== p && q.team === p.team && q.name === p.name)) return null;
    const enemy = result.kills.filter(k => k.attacker === p.name && k.attackerTeam === p.team &&
      k.victimTeam && k.victimTeam !== p.team && !k.teamKill);
    if (enemy.length !== p.kills) return null;
    const shots = enemy.filter(k => !/knife|bayonet|hegrenade|inferno|molotov|taser|world|unknown|c4/i.test(k.weapon));
    if (shots.length < 8) return null;
    const events = shots.filter(unusual);
    const features = [
      events.length / (shots.length + 8),
      events.filter(k => k.headshot).length / (shots.length + 8),
      new Set(events.map(k => k.round)).size / (p.roundsPlayed + 8),
    ];
    return { shots, events, features };
  });
  const pool = samples.filter((x): x is Sample => x !== null);
  const distances = pool.map(a => pool.filter(b => b !== a)
    .map(b => Math.hypot(...a.features.map((v, i) => v - b.features[i])))
    .sort((a,b) => a - b).slice(0, 3).reduce((sum, d) => sum + d, 0) / 3);
  const median = (xs: number[]) => [...xs].sort((a,b) => a - b)[Math.floor(xs.length / 2)];
  const center = median(distances);
  const cutoff = center + Math.max(0.08, 3 * median(distances.map(d => Math.abs(d - center))));
  return samples.map(sample => {
    if (!sample || pool.length < 6) return null;
    const baseline = median(pool.filter(p => p !== sample).map(p => p.events.length / p.shots.length));
    const rate = sample.events.length / sample.shots.length;
    const flagged = new Set(sample.events.map(k => k.round)).size >= 3 &&
      rate >= baseline + 0.15 && distances[pool.indexOf(sample)] > cutoff;
    return { flagged, events: sample.events, kills: sample.shots.length, baseline };
  });
}
