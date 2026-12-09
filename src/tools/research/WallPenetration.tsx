"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import raw from "./data/weapons.json";
import { damageAtRange, type WeaponStats } from "./vdata";

const SLUG = "cs2-wall-penetration-reference";
type Row = WeaponStats & { name: string };
const data = raw as { source: { commit: string; build: string; buildDate: string; fetchedAt: string }; weapons: Row[] };
const TYPES: Record<string, string> = { rifle: "Rifles", sniper_rifle: "Sniper rifles", pistol: "Pistols", submachinegun: "SMGs", shotgun: "Shotguns", machinegun: "Machine guns", taser: "Zeus" };
type Key = "name" | "damage" | "armorPenetration" | "penetration" | "rangeModifier";
const pct = (n: number) => `${(n * 100).toFixed(1).replace(/\.0$/, "")}%`;

export default function WallPenetration() {
  const uid = useId();
  const [type, setType] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "penetration", dir: -1 });
  const [dist, setDist] = useState("1000");
  const done = useRef(false);
  const d = Number(dist);
  const distOk = Number.isFinite(d) && d >= 0 && d <= 8192;

  const rows = useMemo(() => {
    const list = data.weapons.filter((w) => !type || w.type === type);
    return [...list].sort((a, b) => {
      const c = sort.key === "name" ? a.name.localeCompare(b.name) : (a[sort.key] as number) - (b[sort.key] as number);
      return c * sort.dir || a.name.localeCompare(b.name);
    });
  }, [type, sort]);

  useEffect(() => { if ((type || sort.key !== "penetration") && !done.current) { done.current = true; track("tool_complete", SLUG); } }, [type, sort]);

  const th = (key: Key, label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="font-semibold underline-offset-4 hover:underline" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === "name" ? 1 : -1 }))}>
        {label}{sort.key === key ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );

  return (
    <div className="min-w-0">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${uid}-type`}>Weapon class</label>
          <select id={`${uid}-type`} className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All weapons</option>
            {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-dist`}>Distance for the range column (game units)</label>
          <input id={`${uid}-dist`} className="input mono" inputMode="numeric" value={dist} onChange={(e) => setDist(e.target.value)} aria-invalid={!distOk} />
        </div>
      </div>
      {!distOk && <p className="mt-2 text-sm text-danger" role="alert">Enter a distance from 0 to 8192 units.</p>}
      <div className="table-wrap mt-4">
        <table className="table">
          <caption className="sr-only">CS2 weapon penetration, armour and range values from the game files</caption>
          <thead>
            <tr>
              {th("name", "Weapon")}
              {th("penetration", "Penetration power")}
              {th("damage", "Base damage")}
              {th("armorPenetration", "Armour penetration")}
              {th("rangeModifier", "Range modifier")}
              <th scope="col">Damage at {distOk ? d : "—"} u (no wall)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.id}>
                <td>{w.name}<div className="text-xs text-dim">{TYPES[w.type]}{w.bullets > 1 ? ` · ${w.bullets} pellets` : ""}</div></td>
                <td className="mono">{w.penetration}</td>
                <td className="mono">{w.damage}{w.bullets > 1 ? ` × ${w.bullets}` : ""}</td>
                <td className="mono">{pct(w.armorPenetration)} <span className="text-xs text-dim">(ratio {w.armorRatio})</span></td>
                <td className="mono">{w.rangeModifier}</td>
                <td className="mono">{distOk ? damageAtRange(w, d).toFixed(1) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-dim">Values from CS2 build {data.source.build} ({data.source.buildDate}), scripts/weapons.vdata via SteamDatabase GameTracking-CS2 commit {data.source.commit.slice(0, 10)}. Damage at distance ignores walls, armour and hit group. Wall-material reductions are not listed because the game does not expose them as simple per-weapon numbers.</p>
    </div>
  );
}
