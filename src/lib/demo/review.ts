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

export function killTime(k: KillRow) {
  if (k.sec === null || k.sec < 0) return "Round time unavailable";
  return Math.floor(k.sec / 60) + ":" + (k.sec % 60).toFixed(1).padStart(4, "0") + " into round";
}

export function explainContext(k: KillRow, tickRate: number): [string,string][] {
  const c = k.context;
  const lines: [string,string][] = [];
  const timing = (ms:number) => ms >= 1000 ? (ms/1000).toFixed(2)+" s" : ms+" ms";
  if (k.trade) lines.push(["Trade","The victim just killed a teammate. The death location could have given away the position."]);
  if (k.assister) lines.push(["Assist",k.assister + (k.flashAssist ? " received a flash assist." : " assisted this kill.")]);
  if (!c) return [...lines, ["Context","This older analysis lacks shot, position and sound data. Upload the demo again for a fresh analysis."]];
  const anchor = c.fireLagMs === null ? "the kill" : "the matched shot";
  if (c.teammateHitMs !== null) lines.push(["Team information","A teammate damaged the victim " + timing(c.teammateHitMs) + " before " + anchor + ". A callout was possible."]);
  if (c.ownHitMs !== null) lines.push(["Prior contact","The shooter already damaged this opponent " + timing(c.ownHitMs) + " earlier."]);
  if (c.victimShotMs !== null) lines.push(["Gunfire","The victim fired " + timing(c.victimShotMs) + " before " + anchor + "."]);
  if (c.victimSoundMs !== null) lines.push(["Sound","A movement or sound event was recorded for the victim " + timing(c.victimSoundMs) + " before " + anchor + "."]);
  if (!lines.length) lines.push(["Information","No supporting event found in the preceding five seconds. The replay may omit audio or team information."]);
  if (c.penetrationCount) lines.push(["Penetration", c.penetrationCount + " recorded. The demo flag alone cannot tell whether the victim was hidden."]);
  if (c.burstShots) lines.push(["Spray",c.burstShots + " earlier shot(s) with this weapon in the preceding half-second. Check for a continuing burst."]);
  if (c.preAimDegrees !== null) lines.push(["Pre-aim", timing(Math.round(16000/tickRate)) + " before firing, the shooter faced " + c.preAimDegrees + "° away from the victim’s horizontal direction. " +
    (c.preAimDegrees <= 3 ? "They were already lined up horizontally, possibly holding an angle." : "Their view was offset at that sample.")]);
  else lines.push(["Pre-aim","No usable position and view sample before the shot."]);
  lines.push(["Time to shoot", c.alignmentMs === null ? "No measurable run of aligned samples immediately before firing." :
    "The last observed stretch within 3° horizontally began " + timing(c.alignmentMs) + " before firing. Sampled every four ticks over half a second."]);
  if (c.fireLagMs !== null) lines.push(["Shot to kill", c.fireLagMs ? timing(c.fireLagMs) + " from the nearest matching weapon fire event." : "Fire and death were recorded on the same tick."]);
  return lines;
}

// Context can explain a signal without establishing that the shooter used it.
// Preserve the raw rate. Give contextualised events less influence on outlier review.
function contextual(k: KillRow) {
  const c = k.context;
  return k.trade || !!k.assister || !!(c && (c.teammateHitMs !== null || c.ownHitMs !== null ||
    c.victimShotMs !== null || c.victimSoundMs !== null || c.burstShots >= 2));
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
    const supported = events.filter(contextual).length;
    const features = [
      (events.length - supported / 2) / (shots.length + 8),
      events.filter(k => k.headshot).length / (shots.length + 8),
      rounds / (p.roundsPlayed + 8),
    ];
    const other = shots.filter(k => !events.includes(k));
    return { events, other, rounds, supported, features, comparable:p.roundsPlayed>=10 && shots.length>=8,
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
    const flagged = baseline !== null && s.rounds >= 3 && s.events.length - s.supported >= 2 && s.rate! >= baseline + 0.15 && distances[pool.indexOf(s)] > cutoff;
    return { flagged, baseline, supported:s.supported, events:s.events, other:s.other, kills:s.kills, aimSamples:s.aimSamples,
      percent:s.rate === null ? null : Math.round(s.rate * 1000) / 10 };
  });
}
