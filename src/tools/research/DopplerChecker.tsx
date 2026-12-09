"use client";
import { useId, useMemo, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import raw from "./data/doppler.json";
import { decodeImage, thumb, type DopplerDataset, type DopplerEntry } from "./shared";
import { indexTable, parsePaintIndex, phaseByIndex, phasesFor, weaponsWith } from "./doppler.logic";

const SLUG = "cs2-doppler-phase-checker";
const data = raw as DopplerDataset;

function Card({ e, highlight }: { e: DopplerEntry; highlight?: boolean }) {
  const src = thumb(decodeImage(e.image), 256);
  return (
    <li className={`flex min-w-0 flex-col rounded-xl border p-3 ${highlight ? "border-blue-2" : "border-line"}`}>
      <div className="flex aspect-[4/3] items-center justify-center">
        {src && <img src={src} alt={`${e.weapon} | ${e.finish} ${e.phase}`} loading="lazy" decoding="async" width={192} height={144} className="max-h-full w-auto object-contain" referrerPolicy="no-referrer" />}
      </div>
      <p className="mt-2 text-sm font-semibold text-silver">{e.phase}</p>
      <p className="text-xs text-mute">{e.weapon} · {e.finish}</p>
      <p className="mono mt-1 text-[11px] text-dim">paint index {e.paintIndex} · {e.paintKit}</p>
    </li>
  );
}

export default function DopplerChecker() {
  const uid = useId();
  const weapons = useMemo(() => weaponsWith(data), []);
  const table = useMemo(() => indexTable(data), []);
  const [idx, setIdx] = useState("");
  const [weapon, setWeapon] = useState(weapons.find((w) => w.weapon === "Karambit")?.weapon ?? weapons[0]?.weapon ?? "");
  const finishes = weapons.find((w) => w.weapon === weapon)?.finishes ?? [];
  const [finish, setFinish] = useState<DopplerEntry["finish"]>("Doppler");
  const effFinish = finishes.includes(finish) ? finish : finishes[0] ?? "Doppler";
  const done = useRef(false);
  const fire = () => { if (!done.current) { done.current = true; track("tool_complete", SLUG); } };

  const n = parsePaintIndex(idx);
  const hit = n !== null ? phaseByIndex(data, n) : null;
  const grid = phasesFor(data, weapon, effFinish);

  return (
    <div className="min-w-0">
      <h2 className="mb-3 text-lg font-semibold text-silver">Paint index to phase</h2>
      <label className="label" htmlFor={`${uid}-idx`}>Paint index (from an inspect tool or listing)</label>
      <input id={`${uid}-idx`} className="input mono" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="e.g. 418 or Paint index: 418" value={idx}
        onChange={(e) => setIdx(e.target.value)} onBlur={() => hit && fire()} aria-describedby={`${uid}-idx-out`} aria-invalid={idx.trim() !== "" && !hit} />
      <div id={`${uid}-idx-out`} className="mt-3" aria-live="polite">
        {idx.trim() === "" ? <p className="text-sm text-dim">Enter the paint index number. Doppler phases are separate paint kits, so the index identifies the phase exactly.</p>
          : n === null ? <p className="text-sm text-danger" role="alert">Enter a whole number such as 418.</p>
          : !hit ? <p className="text-sm text-danger" role="alert">Paint index {n} is not a Doppler or Gamma Doppler phase in the dataset. Known phase indexes: {table.map((r) => r.paintIndex).join(", ")}.</p>
          : (
            <div>
              <p className="text-silver"><span className="badge badge-blue mr-2">{hit.finish}</span><span className="text-lg font-semibold">{hit.phase}</span> <span className="text-sm text-mute">· paint index {hit.paintIndex} · internal name <span className="mono">{hit.paintKit}</span> · on {hit.entries.length} item{hit.entries.length === 1 ? "" : "s"}</span></p>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label={`Items that use paint index ${hit.paintIndex}`}>
                {hit.entries.map((e) => <Card key={e.weapon + e.paintIndex} e={e} />)}
              </ul>
            </div>
          )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold text-silver">Compare every phase of one knife</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${uid}-w`}>Knife or weapon</label>
          <select id={`${uid}-w`} className="select" value={weapon} onChange={(e) => { setWeapon(e.target.value); fire(); }}>
            {weapons.map((w) => <option key={w.weapon} value={w.weapon}>{w.weapon}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-f`}>Finish</label>
          <select id={`${uid}-f`} className="select" value={effFinish} onChange={(e) => setFinish(e.target.value as DopplerEntry["finish"])}>
            {finishes.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label={`${weapon} ${effFinish} phases`}>
        {grid.map((e) => <Card key={e.paintIndex} e={e} highlight={hit?.paintIndex === e.paintIndex} />)}
      </ul>

      <h2 className="mb-3 mt-8 text-lg font-semibold text-silver">Paint index reference</h2>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Doppler and Gamma Doppler paint indexes and their phases</caption>
          <thead><tr><th scope="col">Paint index</th><th scope="col">Finish</th><th scope="col">Phase</th><th scope="col">Internal paint kit</th><th scope="col">Items</th></tr></thead>
          <tbody>{table.map((r) => <tr key={r.paintIndex}><td className="mono">{r.paintIndex}</td><td>{r.finish}</td><td>{r.phase}</td><td className="mono">{r.paintKit}</td><td>{r.weapons}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-dim">Data: ByMykel/CSGO-API at commit {data.source.commit.slice(0, 10)}, fetched {data.source.fetchedAt}. Images are Valve’s official item renders served by the Steam CDN.</p>
    </div>
  );
}
