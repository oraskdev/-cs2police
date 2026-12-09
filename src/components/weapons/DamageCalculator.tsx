"use client";
import { useId, useState } from "react";
import { ARMOUR_LABEL, HITGROUPS, hitDamage, hitsToKill, minTimeToKillMs, type Armour, type Weapon } from "@/content/weapons";

type W = Pick<Weapon, "name" | "damage" | "rangeModifier" | "headshotMultiplier" | "armorPenetration" | "range" | "cycleTime" | "bullets">;

/** Interactive per-hitbox damage for one weapon at a chosen distance, armour state and target health. Pure maths, no network. */
export default function DamageCalculator({ w }: { w: W }) {
  const uid = useId();
  const [dist, setDist] = useState(Math.min(1000, w.range));
  const [armour, setArmour] = useState<Armour>("helmet");
  const [hp, setHp] = useState(100);
  const unit = w.bullets > 1 ? "pellet" : "shot";
  const hpOk = Number.isFinite(hp) && hp >= 1 && hp <= 100;
  return (
    <div className="min-w-0">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={`${uid}-d`}>Distance: <span className="mono text-silver">{dist}</span> units</label>
          <input id={`${uid}-d`} type="range" min={0} max={w.range} step={w.range > 1000 ? 50 : 10} value={dist} onChange={(e) => setDist(Number(e.target.value))} className="w-full" />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-a`}>Target armour</label>
          <select id={`${uid}-a`} className="select" value={armour} onChange={(e) => setArmour(e.target.value as Armour)}>
            {(Object.keys(ARMOUR_LABEL) as Armour[]).map((a) => <option key={a} value={a}>{ARMOUR_LABEL[a]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-hp`}>Target health</label>
          <input id={`${uid}-hp`} className="input mono" inputMode="numeric" value={Number.isFinite(hp) ? hp : ""} onChange={(e) => setHp(Number(e.target.value))} aria-invalid={!hpOk} />
        </div>
      </div>
      {!hpOk && <p className="mt-2 text-sm text-danger" role="alert">Enter a health value from 1 to 100.</p>}
      <div className="table-wrap mt-4" aria-live="polite">
        <table className="table">
          <caption className="sr-only">{w.name} damage per {unit} at {dist} units against {ARMOUR_LABEL[armour].toLowerCase()}</caption>
          <thead><tr><th scope="col">Hitbox</th><th scope="col">Damage per {unit}</th><th scope="col">{w.bullets > 1 ? "Pellets" : "Shots"} to kill</th>{w.bullets === 1 && <th scope="col">Fastest kill</th>}</tr></thead>
          <tbody>
            {HITGROUPS.map((g) => {
              const n = hpOk ? hitsToKill(w, g.key, armour, dist, hp) : null;
              return (
                <tr key={g.key}>
                  <td>{g.label}</td>
                  <td className="mono">{hitDamage(w, g.key, armour, dist)}</td>
                  <td className="mono">{n ?? "—"}</td>
                  {w.bullets === 1 && <td className="mono">{n ? `${minTimeToKillMs(w, n)} ms` : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="hint">Rounded down like the game. Assumes every {unit} hits, no wall in between and armour that does not run out. {w.bullets === 1 ? "Fastest kill is (shots − 1) × the time between shots; real fights are slower because of recoil and spread." : "A shotgun shot fires several pellets; the pellet count is how many must land, across one or more shots."}</p>
    </div>
  );
}
