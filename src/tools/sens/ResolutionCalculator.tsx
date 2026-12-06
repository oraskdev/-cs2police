"use client";
import { NumberField, ResultRow } from "@/components/client-ui";
import { ASPECT_FAMILIES, COMMON_RESOLUTIONS, REF_H, REF_W, aspectInfo } from "./resolution.logic";
import { fmt } from "./sens.logic";
import { Note, Problem, Stat, n, useComplete, useSensValue } from "./shared";

const REF_PIXELS = REF_W * REF_H;

export default function ResolutionCalculator() {
  const [w, setW] = useSensValue("resW", 1280);
  const [h, setH] = useSensValue("resH", 960);
  const a = aspectInfo(n(w), n(h));
  const done = useComplete("cs2-resolution-calculator", a !== null);
  const pick = (x: number, y: number) => { setW(x); setH(y); };
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField id="rc-w" label="Width" value={w} onChange={setW} min={1} max={32768} step={1} suffix="px" />
        <NumberField id="rc-h" label="Height" value={h} onChange={setH} min={1} max={32768} step={1} suffix="px" />
      </div>
      {a === null && <Problem>Enter a width and height between 1 and 32768 pixels.</Problem>}
      <div className="mt-6" aria-live="polite">
        {a && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat accent label="Aspect ratio" value={a.family ? a.family.id : a.exact} sub={a.family && a.family.id !== a.exact ? `exactly ${a.exact} (${fmt(a.decimal, 4)} : 1)` : `${fmt(a.decimal, 4)} : 1`} />
              <Stat label="Pixels" value={a.pixels.toLocaleString("en-US")} sub={`${fmt(a.megapixels, 2)} megapixels`} />
              <Stat label="vs 1920×1080" value={`${fmt(a.vs1080 * 100, 1)} %`} sub={Math.abs(a.vs1080Pct) < 0.05 ? "the same pixel count" : `${fmt(Math.abs(a.vs1080Pct), 1)} % ${a.vs1080Pct < 0 ? "fewer" : "more"} pixels to render`} />
            </div>
            <div className="mt-4">
              <ResultRow label="Horizontal FOV in CS2 at this aspect ratio" value={`${fmt(a.hFov, 2)}°`} />
              <ResultRow label="Vertical FOV (the same at every aspect ratio)" value={`${fmt(a.vFov, 2)}°`} />
              <ResultRow label="Resolution" value={`${a.width}×${a.height}`} copy={`${a.width}x${a.height}`} />
            </div>
            {!a.family && <p className="mt-3 text-sm text-mute">This is not one of the five common families (5:4, 4:3, 16:10, 16:9, 21:9), so the exact reduced ratio is shown.</p>}
          </>
        )}
      </div>

      <h3 className="mt-8 text-sm font-semibold text-silver">Common resolutions by aspect ratio</h3>
      <p className="hint">Select one to load it. Your game only lists modes that your monitor and graphics driver report.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {ASPECT_FAMILIES.map((f) => (
          <div key={f.id} className="min-w-0 rounded-xl border border-line bg-ink-2 p-3">
            <p className="text-sm font-semibold text-silver">{f.label}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {COMMON_RESOLUTIONS[f.id].map(([x, y]) => {
                const on = a !== null && a.width === x && a.height === y;
                return (
                  <li key={`${x}x${y}`}>
                    <button type="button" aria-pressed={on} className={`btn btn-sm mono ${on ? "btn-primary" : "btn-ghost"}`} onClick={() => pick(x, y)} title={`${fmt(((x * y) / REF_PIXELS) * 100, 0)} % of the pixels of 1920×1080`}>
                      {x}×{y}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <Note>Pixel count is a rough guide to GPU load only. Frame rate in CS2 is often limited by the CPU, so fewer pixels does not guarantee proportionally more FPS.</Note>
    </div>
  );
}
