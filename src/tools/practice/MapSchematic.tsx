"use client";
import { useState } from "react";
import { VIEWBOX, type Callout, type GameMap } from "@/content/maps/types";

type Quiz = { targetId: string; reveal: boolean };

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function zoneKind(c: Callout): "site" | "t" | "ct" | "zone" {
  if (c.id === "a-site" || c.id === "b-site") return "site";
  if (c.id === "t-spawn") return "t";
  if (c.id === "ct-spawn") return "ct";
  return "zone";
}

const KIND_CLASS = {
  site: "border-blue bg-[rgba(66,141,255,.30)]",
  t: "border-dashed border-[#c9d5e8] bg-[rgba(230,237,247,.08)]",
  ct: "border-dashed border-blue-2 bg-[rgba(107,166,255,.14)]",
  zone: "border-line-2 bg-[#12233c]",
} as const;

/**
 * Original abstract zone diagram drawn from our own grid data: rounded boxes for named positions and straight
 * lines for the routes between them. It is deliberately not to scale and is not based on any in-game radar image.
 */
export function MapSchematic({ map, selectedId, onSelect, quiz }: { map: GameMap; selectedId?: string | null; onSelect?: (id: string) => void; quiz?: Quiz }) {
  const byId = new Map(map.callouts.map((c) => [c.id, c]));
  const label = quiz
    ? `Schematic diagram of ${map.name} with one zone highlighted for the quiz. Not to scale.`
    : `Schematic diagram of ${map.name} showing ${map.callouts.length} named callout zones and the routes between them, with T Spawn at the bottom, CT Spawn at the top and bombsites A and B marked. Not to scale. Every callout is also listed in text on this page.`;
  return (
    <figure className="m-0">
      <div className="@container relative mx-auto w-full max-w-[720px] overflow-hidden rounded-xl border border-line bg-[#0a121f]" style={{ aspectRatio: `${VIEWBOX.w} / ${VIEWBOX.h}` }}>
        <svg viewBox={`0 0 ${VIEWBOX.w} ${VIEWBOX.h}`} className="absolute inset-0 h-full w-full" role="img" aria-label={label}>
          <defs>
            <pattern id={`grid-${map.slug}`} width="50" height="55" patternUnits="userSpaceOnUse">
              <path d="M50 0H0V55" fill="none" stroke="rgba(66,141,255,.07)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={VIEWBOX.w} height={VIEWBOX.h} fill={`url(#grid-${map.slug})`} />
          {(map.frames ?? []).map((f) => (
            <g key={f.label}>
              <rect x={f.x + 1} y={f.y + 1} width={f.w - 2} height={f.h - 2} rx="10" fill="rgba(66,141,255,.05)" stroke="#33507d" strokeWidth="1.5" strokeDasharray="6 5" />
              <text x={f.x + 10} y={f.y + 17} fill="#a3b3cc" fontSize="11" fontFamily="var(--font-mono)" letterSpacing="1">{f.label.toUpperCase()}</text>
            </g>
          ))}
          <g stroke="#3f5f92" strokeWidth="2" strokeLinecap="round" opacity={quiz ? 0.55 : 0.9}>
            {map.links.map(([a, b]) => {
              const p = byId.get(a);
              const q = byId.get(b);
              if (!p || !q) return null;
              return <line key={`${a}-${b}`} x1={p.x + p.w / 2} y1={p.y + p.h / 2} x2={q.x + q.w / 2} y2={q.y + q.h / 2} />;
            })}
          </g>
          <text x="12" y={VIEWBOX.h - 14} fill="#a3b3cc" fontSize="12" fontFamily="var(--font-mono)" letterSpacing="1.5">SCHEMATIC — NOT TO SCALE</text>
          <text x={VIEWBOX.w - 12} y={VIEWBOX.h - 14} textAnchor="end" fill="#8496b3" fontSize="12" fontFamily="var(--font-mono)" letterSpacing="1">{map.name.toUpperCase()} · CS2POLICE</text>
        </svg>
        {map.callouts.map((c, i) => {
          const kind = zoneKind(c);
          const style = { left: pct(c.x, VIEWBOX.w), top: pct(c.y, VIEWBOX.h), width: pct(c.w, VIEWBOX.w), height: pct(c.h, VIEWBOX.h) };
          const base = "absolute flex items-center justify-center overflow-hidden rounded-md border text-center text-silver";
          if (quiz) {
            const isTarget = c.id === quiz.targetId;
            return (
              <div key={c.id} aria-hidden="true" style={style} className={`${base} ${isTarget ? "z-10 border-2 border-warn bg-[rgba(251,191,36,.22)] shadow-[0_0_0_3px_rgba(251,191,36,.35)]" : "border-line bg-[#101d31]"}`}>
                {isTarget && (quiz.reveal
                  ? <span className="px-0.5 text-[clamp(9px,2.1cqw,13px)] font-bold leading-[1.1] break-words">{c.name}</span>
                  : <span className="mono text-[clamp(14px,4cqw,22px)] font-bold text-warn">?</span>)}
              </div>
            );
          }
          const selected = selectedId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              style={style}
              aria-pressed={selected}
              aria-label={`${i + 1}. ${c.name}, ${c.area}`}
              title={c.name}
              onClick={() => onSelect?.(c.id)}
              className={`${base} cursor-pointer transition-colors hover:border-blue-2 focus-visible:z-20 ${selected ? "z-10 border-2 border-blue-2 bg-[rgba(66,141,255,.45)] shadow-[0_0_0_3px_rgba(107,166,255,.35)]" : KIND_CLASS[kind]}`}
            >
              <span className="mono text-[clamp(10px,3.4cqw,13px)] font-bold @[520px]:hidden">{i + 1}</span>
              <span className="hidden px-0.5 text-[clamp(9px,1.95cqw,13px)] font-semibold leading-[1.12] break-words @[520px]:block">
                {kind === "site" ? <span className="display block text-[1.5em] font-bold leading-none text-white">{c.id === "a-site" ? "A" : "B"}</span> : null}
                {kind === "site" ? "Site" : c.name}
              </span>
            </button>
          );
        })}
      </div>
      <figcaption className="mx-auto mt-2 max-w-[720px] text-xs leading-relaxed text-dim">
        Schematic — not to scale. An original abstract diagram of how the named positions connect, drawn by CS2Police. It is not the in-game radar and does not show real distances or angles.
      </figcaption>
    </figure>
  );
}

/** Schematic plus a live detail panel: select a zone (click, tap or keyboard) to read its callout. */
export function MapExplorer({ map }: { map: GameMap }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const idx = map.callouts.findIndex((c) => c.id === selectedId);
  const sel = idx >= 0 ? map.callouts[idx] : null;
  return (
    <div>
      <MapSchematic map={map} selectedId={selectedId} onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))} />
      <div className="mx-auto mt-4 min-h-[112px] max-w-[720px] rounded-xl border border-line bg-[rgba(15,24,38,.7)] p-4" aria-live="polite">
        {sel ? (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <span className="mono text-sm text-dim">#{idx + 1}</span>
              <span className="display text-lg font-semibold text-silver">{sel.name}</span>
              <span className="badge badge-blue">{sel.area}</span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#cdd8ea]">{sel.description}</p>
            {sel.aliases.length > 0 && <p className="mt-1 text-sm text-mute">Also called: {sel.aliases.join(", ")}</p>}
          </>
        ) : (
          <p className="text-sm leading-relaxed text-mute">Select any zone on the schematic to read its callout. On small screens zones show a number that matches the callout list; on wider screens they show the name. Use Tab and Enter to do the same from the keyboard.</p>
        )}
      </div>
    </div>
  );
}
