"use client";
import { useRef, type KeyboardEvent } from "react";
import { KEYBOARD_ROWS, MOUSE_KEYS, NAV_KEYS, NUMPAD_KEYS, type KeyDef } from "./keybinds.logic";

type Props = {
  selected: string | null;
  onSelect: (id: string) => void;
  /** Short text shown under the key cap when the key is bound. */
  boundLabel: (id: string) => string | null;
  /** Which clusters to show. */
  show?: { main?: boolean; nav?: boolean; mouse?: boolean; numpad?: boolean };
  name: string;
};

function Key({ k, selected, bound, onSelect, tall = false }: { k: KeyDef; selected: boolean; bound: string | null; onSelect: (id: string) => void; tall?: boolean }) {
  return (
    <button
      type="button"
      data-key={k.id}
      tabIndex={selected ? 0 : -1}
      aria-pressed={selected}
      aria-label={`${k.label} key${k.id !== k.label ? ` (${k.id})` : ""}, ${bound ? `bound to ${bound}` : "not bound"}`}
      title={bound ? `${k.id}: ${bound}` : k.id}
      onClick={() => onSelect(k.id)}
      style={{ flexGrow: k.w ?? 1, flexBasis: 0 }}
      className={`relative flex ${tall ? "h-14" : "h-12"} min-w-0 flex-col items-center justify-center rounded-md border px-0.5 text-xs font-semibold transition-colors ${
        selected ? "border-blue bg-blue text-[#06101f]" : bound ? "border-line-2 bg-panel-2 text-silver hover:border-blue" : "border-line bg-ink-2 text-dim hover:border-line-2 hover:text-silver"
      }`}
    >
      <span className="mono leading-none">{k.label}</span>
      {bound && <span className={`mt-1 w-full truncate px-0.5 text-center text-[9px] font-medium leading-none ${selected ? "text-[#06101f]" : "text-blue-2"}`}>{bound}</span>}
      {bound && !selected && <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-blue" />}
    </button>
  );
}

/** Original HTML keyboard. One tab stop; arrow keys move between keys, Enter/Space selects. */
export default function Keyboard({ selected, onSelect, boundLabel, show = { main: true, nav: true, mouse: true, numpad: true }, name }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    const keys = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button[data-key]") ?? []);
    const i = keys.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    let next = i;
    if (e.key === "ArrowRight") next = Math.min(keys.length - 1, i + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, i - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    else {
      // Nearest key in the row above / below by horizontal centre.
      const cur = keys[i].getBoundingClientRect();
      const dir = e.key === "ArrowDown" ? 1 : -1;
      let best = -1, bestScore = Infinity;
      keys.forEach((k, j) => {
        const r = k.getBoundingClientRect();
        const dy = (r.top - cur.top) * dir;
        if (dy < 8) return;
        const score = dy * 3 + Math.abs(r.left + r.width / 2 - (cur.left + cur.width / 2));
        if (score < bestScore) { bestScore = score; best = j; }
      });
      if (best >= 0) next = best;
    }
    keys[next]?.focus();
    const id = keys[next]?.dataset.key;
    if (id) onSelect(id);
  };
  const first = show.main ? KEYBOARD_ROWS[0][0].id : show.numpad ? NUMPAD_KEYS[0].id : NAV_KEYS[0].id;
  const sel = selected ?? first;
  const cap = (k: KeyDef, tall = false) => <Key key={k.id} k={k} selected={sel === k.id} bound={boundLabel(k.id)} onSelect={onSelect} tall={tall} />;
  return (
    <div ref={ref} role="group" aria-label={`${name}. Use the arrow keys to move between keys.`} onKeyDown={onKeyDown} className="space-y-3">
      {show.main && (
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[620px] space-y-1.5">
            {KEYBOARD_ROWS.map((row, i) => <div key={i} className="flex gap-1.5">{row.map((k) => cap(k))}</div>)}
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {show.numpad && (
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">Numpad</p>
            <div className="grid grid-cols-4 gap-1.5">{NUMPAD_KEYS.map((k) => <div key={k.id} className="flex">{cap(k, true)}</div>)}</div>
          </div>
        )}
        {show.nav && (
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">Navigation</p>
            <div className="grid grid-cols-3 gap-1.5">{NAV_KEYS.slice(0, 6).map((k) => <div key={k.id} className="flex">{cap(k)}</div>)}</div>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">{NAV_KEYS.slice(6).map((k) => <div key={k.id} className="flex">{cap(k)}</div>)}</div>
          </div>
        )}
        {show.mouse && (
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">Mouse</p>
            <div className="grid grid-cols-3 gap-1.5">{MOUSE_KEYS.map((k) => <div key={k.id} className="flex">{cap(k)}</div>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
