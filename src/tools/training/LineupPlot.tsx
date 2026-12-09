import type { Lineup } from "@/content/lineups/types";
import { project, type Projection } from "./lineups.logic";

/**
 * Top-down scatter of lineup coordinates. Deliberately not a map image: no Valve radar art is used, only the
 * dataset's own x/y numbers, so the picture shows relative positions and throw direction.
 */
export function LineupPlot({ proj, all, selected, onSelect, label }: { proj: Projection; all: readonly Lineup[]; selected?: Lineup | null; onSelect?: (l: Lineup) => void; label: string }) {
  const s = selected ? project(proj, selected.stand) : null;
  const d = selected ? project(proj, selected.land) : null;
  const r = selected?.radius ? Math.max(4, selected.radius * proj.scale) : 8;
  return (
    <svg viewBox={`0 0 ${proj.w} ${proj.h}`} className="h-auto w-full rounded-xl border border-line-2 bg-[#0a121f]" role="img" aria-label={label}>
      <defs>
        <marker id="lp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#ffcc4d" /></marker>
      </defs>
      <text x={proj.w - 10} y={20} textAnchor="end" fill="#8fa3bf" fontSize="12">N ↑ · relative positions, not to a map image</text>
      {all.map((l) => {
        const p = project(proj, l.land);
        return (
          <circle key={`d-${l.id}`} cx={p.x} cy={p.y} r={3} fill="rgba(230,237,247,.25)" className={onSelect ? "cursor-pointer" : undefined} onClick={onSelect ? () => onSelect(l) : undefined}>
            <title>{l.name}</title>
          </circle>
        );
      })}
      {s && d && (
        <g>
          <line x1={s.x} y1={s.y} x2={d.x} y2={d.y} stroke="#ffcc4d" strokeWidth={2} strokeDasharray="6 5" markerEnd="url(#lp-arrow)" />
          <circle cx={d.x} cy={d.y} r={r} fill="rgba(255,204,77,.15)" stroke="#ffcc4d" strokeWidth={2} />
          <circle cx={s.x} cy={s.y} r={7} fill="#428dff" stroke="#e6edf7" strokeWidth={2} />
          <text x={s.x + 10} y={s.y + 4} fill="#cfe0ff" fontSize="13" fontWeight={700}>Stand</text>
          <text x={d.x + r + 4} y={d.y + 4} fill="#ffe08a" fontSize="13" fontWeight={700}>Lands</text>
        </g>
      )}
    </svg>
  );
}
