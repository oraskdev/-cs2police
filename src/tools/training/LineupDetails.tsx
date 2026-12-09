import Link from "next/link";
import { getMap } from "@/content/maps";
import { GRENADE_LABEL, LINEUP_MAP_NAME, LINEUP_SOURCE, type Lineup, type LineupMap } from "@/content/lineups/types";
import { throwDistance } from "./lineups.logic";

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Everything the dataset records about one lineup, as text. */
export function LineupDetails({ l, hideName = false }: { l: Lineup; hideName?: boolean }) {
  const mapName = LINEUP_MAP_NAME[l.map as LineupMap] ?? l.map;
  return (
    <div className="min-w-0 text-sm">
      {!hideName && <h3 className="display text-lg font-semibold text-silver">{l.name}</h3>}
      <p className="mt-1 flex flex-wrap gap-2">
        <span className="badge badge-blue">{GRENADE_LABEL[l.type]}</span>
        <span className="badge">{mapName}</span>
        <span className="badge">{l.jump ? "Jump throw" : "No jump throw flag"}</span>
      </p>
      <dl className="mt-3 grid gap-2">
        <div><dt className="text-dim">Where to stand</dt><dd className="text-[#cdd8ea]">{l.standNote || "No extra note from the author."} <span className="mono text-xs text-dim">(x {fmt(l.stand[0])}, y {fmt(l.stand[1])}, z {fmt(l.stand[2])})</span></dd></div>
        <div><dt className="text-dim">Where to aim</dt><dd className="text-[#cdd8ea]">{l.aimNote || "No aim note from the author."} <span className="mono text-xs text-dim">(view pitch {fmt(l.aim[0])}°, yaw {fmt(l.aim[1])}°)</span></dd></div>
        <div><dt className="text-dim">Where it lands</dt><dd className="text-[#cdd8ea]"><span className="mono text-xs text-dim">x {fmt(l.land[0])}, y {fmt(l.land[1])}, z {fmt(l.land[2])}</span>{l.radius ? ` · target circle ${l.radius} units` : ""} · about {fmt(throwDistance(l))} units from the standing spot</dd></div>
      </dl>
      <p className="mt-3 text-xs text-dim">
        Lineup from <a href={LINEUP_SOURCE.url} rel="noopener nofollow" target="_blank" className="underline underline-offset-2">{LINEUP_SOURCE.repo}</a> ({LINEUP_SOURCE.licence} licence). Practise it in-game with the author’s <a href={LINEUP_SOURCE.workshop} rel="noopener nofollow" target="_blank" className="underline underline-offset-2">Steam Workshop map guides</a>.
        {getMap(l.map) && <> Callouts: <Link href={`/maps/${l.map}`} className="underline underline-offset-2">{mapName} callouts</Link>.</>}
      </p>
    </div>
  );
}
