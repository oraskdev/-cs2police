"use client";
import { useEffect, useMemo, useState } from "react";
import { LINEUPS } from "@/content/lineups";
import { GRENADE_LABEL, GRENADE_TYPES, LINEUP_MAPS, LINEUP_MAP_NAME, type GrenadeType, type LineupMap } from "@/content/lineups/types";
import { filterLineups, projection } from "./lineups.logic";
import { LineupPlot } from "./LineupPlot";
import { LineupDetails } from "./LineupDetails";
import { AcademyLink } from "./SaveNote";

const PAGE = 40;

export default function LineupFinder() {
  const [map, setMap] = useState<string>("mirage");
  const [type, setType] = useState<GrenadeType | "">("");
  const [jump, setJump] = useState<"any" | "jump" | "standing">("any");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const m = p.get("map"), t = p.get("type");
    if (m && (LINEUP_MAPS as readonly string[]).includes(m)) setMap(m);
    if (t && (GRENADE_TYPES as string[]).includes(t)) setType(t as GrenadeType);
  }, []);

  const results = useMemo(() => filterLineups(LINEUPS, { map: map || undefined, type, q, jump }), [map, type, q, jump]);
  const sel = results.find((l) => l.id === selId) ?? results[0] ?? null;
  const plotMap = sel?.map ?? map;
  const proj = useMemo(() => projection(LINEUPS.filter((l) => l.map === plotMap)), [plotMap]);
  const plotPool = useMemo(() => results.filter((l) => l.map === plotMap), [results, plotMap]);
  const reset = () => { setSelId(null); setShown(PAGE); };

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="lf-map">Map</label>
          <select id="lf-map" className="select" value={map} onChange={(e) => { setMap(e.target.value); reset(); }}>
            <option value="">All maps ({LINEUPS.length})</option>
            {LINEUP_MAPS.map((m) => <option key={m} value={m}>{LINEUP_MAP_NAME[m]} ({LINEUPS.filter((l) => l.map === m).length})</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="lf-type">Grenade</label>
          <select id="lf-type" className="select" value={type} onChange={(e) => { setType(e.target.value as GrenadeType | ""); reset(); }}>
            <option value="">All grenades</option>
            {GRENADE_TYPES.map((t) => <option key={t} value={t}>{GRENADE_LABEL[t]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="lf-jump">Throw</label>
          <select id="lf-jump" className="select" value={jump} onChange={(e) => { setJump(e.target.value as typeof jump); reset(); }}>
            <option value="any">Any throw</option>
            <option value="jump">Jump throws only</option>
            <option value="standing">Without the jump-throw flag</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="lf-q">Search</label>
          <input id="lf-q" className="input" type="search" value={q} placeholder="e.g. heaven, window, ct" onChange={(e) => { setQ(e.target.value); reset(); }} autoComplete="off" />
        </div>
      </div>
      <p className="hint" role="status" aria-live="polite" data-testid="lf-count">{results.length} {results.length === 1 ? "lineup" : "lineups"} found{map ? ` on ${LINEUP_MAP_NAME[map as LineupMap]}` : ""}.</p>

      {results.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line-2 p-5 text-center text-sm text-mute">No lineups match. Try another map, grenade or a shorter search.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="min-w-0">
            <ul className="grid max-h-[560px] gap-1.5 overflow-y-auto pr-1" aria-label="Matching lineups">
              {results.slice(0, shown).map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => setSelId(l.id)} aria-pressed={sel?.id === l.id} className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${sel?.id === l.id ? "border-blue bg-[rgba(66,141,255,.12)] text-silver" : "border-line text-[#cdd8ea] hover:border-line-2"}`}>
                    <span className="block break-words font-semibold">{l.name}</span>
                    <span className="block text-xs text-dim">{GRENADE_LABEL[l.type]} · {LINEUP_MAP_NAME[l.map as LineupMap]}{l.jump ? " · jump throw" : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
            {results.length > shown && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more</button>}
          </div>
          {sel && (
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
              <LineupPlot proj={proj} all={plotPool} selected={sel} onSelect={(l) => setSelId(l.id)} label={`Top-down plot of ${plotPool.length} matching lineups on ${LINEUP_MAP_NAME[plotMap as LineupMap]}. Selected: ${sel.name}, thrown from the blue dot to the yellow circle.`} />
              <LineupDetails l={sel} />
            </div>
          )}
        </div>
      )}
      <AcademyLink />
    </div>
  );
}
