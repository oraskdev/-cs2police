import type { DemoResult, KillRow } from "./analyze";

export function killReasons(k: KillRow, tickRate: number) {
  const reasons: string[] = [];
  if (k.wallbang) reasons.push("Penetration recorded. The shot passed through material. Check common spam angles and whether the victim was visible earlier.");
  if (k.throughSmoke) reasons.push("Smoke crossing recorded. Check smoke edges, sound and recent enemy positions.");
  if (k.attackerBlind) reasons.push("The shooter was flagged as flashed. The event does not establish how obscured their screen was.");
  if (k.turn4 !== undefined && k.turn4 >= 35 && k.headshot)
    reasons.push("Fast aim change. View rotated " + k.turn4 + "° in the four ticks ending at this headshot (about " +
      Math.round(4000/tickRate) + " ms). A legitimate flick or movement just after firing can produce the same result.");
  return reasons;
}

// A descriptive score is available even in short games. Only fit the k-nearest
// neighbours model when enough comparable players have meaningful samples.
export function reviewPlayers(result: DemoResult) {
  const samples = result.players.map(p => {
    if (p.slot === undefined && result.players.some(q => q !== p && q.team === p.team && q.name === p.name)) return null;
    const enemy = result.kills.filter(k => (p.slot === undefined ?
      k.attacker === p.name && k.attackerTeam === p.team : k.attackerSlot === p.slot) && !k.teamKill);
    if (enemy.length !== p.kills) return null;
    const shots = enemy.filter(k => k.weapon && !/knife|bayonet|hegrenade|inferno|molotov|taser|world|unknown|c4|decoy/i.test(k.weapon));
    const events = shots.filter(k => killReasons(k,result.tickRate).length > 0);
    const rounds = new Set(events.map(k => k.round)).size;
    const features = [
      events.length / (shots.length + 8),
      events.filter(k => k.headshot).length / (shots.length + 8),
      rounds / (p.roundsPlayed + 8),
    ];
    return { events, rounds, features, comparable:p.roundsPlayed>=10 && shots.length>=8,
      kills:shots.length, aimSamples:shots.filter(k=>k.turn4!==undefined).length,
      rate:shots.length ? events.length / shots.length : null };
  });
  const pool = samples.filter((s): s is NonNullable<typeof s> => !!s?.comparable);
  const distances = pool.map(a => pool.filter(b => b !== a)
    .map(b => Math.hypot(...a.features.map((v, i) => v - b.features[i])))
    .sort((a,b) => a - b).slice(0, 3).reduce((sum, d) => sum + d, 0) / 3);
  const median = (xs: number[]) => [...xs].sort((a,b) => a - b)[Math.floor(xs.length / 2)];
  const center = pool.length ? median(distances) : 0;
  const cutoff = center + Math.max(0.08, 3 * (pool.length ? median(distances.map(d => Math.abs(d - center))) : 0));
  return samples.map(s => {
    if (!s) return null;
    const baseline = s.comparable && pool.length >= 6 ? median(pool.filter(p => p !== s).map(p => p.rate!)) : null;
    const flagged = baseline !== null && s.rounds >= 3 && s.rate! >= baseline + 0.15 && distances[pool.indexOf(s)] > cutoff;
    return { flagged, baseline, events:s.events, kills:s.kills, aimSamples:s.aimSamples,
      percent:s.rate === null ? null : Math.round(s.rate * 1000) / 10 };
  });
}
