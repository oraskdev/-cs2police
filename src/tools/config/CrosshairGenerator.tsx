"use client";
import { useMemo, useState } from "react";
import CrosshairPreview from "./CrosshairPreview";
import {
  COLOUR_PRESETS, DEFAULT_CROSSHAIR, OUTLINE_NAMES, STYLE_NAMES, crosshairCommands, decodeShareCode, encodeShareCode, fromHex,
  normalizeCrosshair, toHex, type Crosshair,
} from "./crosshair.logic";
import { Choice, Note, Out, Section, Slider, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-crosshair-generator";
const HEIGHTS = [720, 768, 900, 1080, 1200, 1440, 2160];

export default function CrosshairGenerator() {
  /** Serialisable state: a plain `Crosshair` object. */
  const [raw, setState, reset] = usePersistedState<Crosshair>("crosshair", DEFAULT_CROSSHAIR);
  const c = useMemo(() => normalizeCrosshair(raw), [raw]);
  const set = (patch: Partial<Crosshair>) => setState((p) => ({ ...p, ...patch }));
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const share = useMemo(() => encodeShareCode(c), [c]);
  const commands = useMemo(() => crosshairCommands(c).join("\n"), [c]);
  const isStyle2 = c.style === 2;
  const isDynamic = [0, 1, 2, 7].includes(c.style);

  const importCode = () => {
    const r = decodeShareCode(code);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    if (r.format === "legacy-v1") return setMsg({ ok: false, text: "That is a CS:GO-era code. Its sizes use the old resolution-dependent units, which cannot be converted exactly to the pixel-based system. Open it in the Crosshair Code Decoder to read its values." });
    setState(r.crosshair);
    setMsg({ ok: true, text: r.format === "cs2-v1" ? "Imported. Edit below; the share code updates as you change settings." : "Imported from a September 2026 legacy code and converted to the current format. CS2 no longer accepts the old code, so use the new one below." });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:self-start">
        <CrosshairPreview crosshair={c} />
        <div aria-live="polite" className="space-y-4">
          <Out slug={SLUG} label="Crosshair share code (CS2 format)" value={share} rows={2} />
          <Out slug={SLUG} label="Console commands" value={commands} rows={10} filename="crosshair.cfg" />
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <Section title="Import a share code" eyebrow="Optional">
          <label className="label" htmlFor="xh-import">Crosshair share code</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="xh-import" className="input mono min-w-0 text-sm" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && importCode()} placeholder="CS… (44 characters after CS)" autoComplete="off" spellCheck={false} maxLength={80} aria-describedby="xh-import-msg" aria-invalid={msg ? !msg.ok : undefined} />
            <button type="button" className="btn btn-ghost shrink-0" onClick={importCode}>Import</button>
          </div>
          <p id="xh-import-msg" role={msg && !msg.ok ? "alert" : "status"} className={`mt-2 text-sm ${msg ? (msg.ok ? "text-ok" : "text-danger") : "text-dim"}`}>
            {msg ? msg.text : "Accepts current CS codes and the CSGO- codes produced between 22 and 29 September 2026."}
          </p>
        </Section>

        <Section title="Shape" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset to CS2 default</button>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice id="xh-style" label="Style" value={c.style} onChange={(v) => set({ style: v })} options={STYLE_NAMES.map((n, i) => ({ value: i, label: `${i} · ${n}` }))} />
            <Choice id="xh-height" label="Authored at screen height" value={HEIGHTS.includes(c.screenHeight) ? c.screenHeight : 1080} onChange={(v) => set({ screenHeight: v })} options={HEIGHTS.map((h) => ({ value: h, label: `${h}p` }))} hint="Pixel sizes are relative to this height; CS2 rescales them on other resolutions." />
            <Slider id="xh-length" label="Length" unit="px" value={c.length} min={0} max={100} step={1} onChange={(v) => set({ length: v })} />
            <Slider id="xh-thickness" label="Thickness" unit="px" value={c.thickness} min={0} max={32} step={1} onChange={(v) => set({ thickness: v })} hint="Drawn at a minimum of 1 pixel." />
            <Slider id="xh-gap" label="Gap" unit="px" value={c.gap} min={-10} max={128} step={1} onChange={(v) => set({ gap: v })} hint="Negative gaps only take effect on the classic dynamic style." />
            <Choice id="xh-outline" label="Outline" value={c.outlineMode} onChange={(v) => set({ outlineMode: v })} options={OUTLINE_NAMES.map((n, i) => ({ value: i, label: n }))} hint="Half outline draws only the top-left edges." />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Toggle id="xh-dot" label="Centre dot" checked={c.centerDot} onChange={(v) => set({ centerDot: v })} />
            <Toggle id="xh-t" label="T-style" checked={c.tStyle} onChange={(v) => set({ tStyle: v })} />
            <Toggle id="xh-recoil" label="Follow recoil" checked={c.followRecoil} onChange={(v) => set({ followRecoil: v })} />
          </div>
        </Section>

        <Section title="Colour">
          <div role="group" aria-label="Colour presets" className="flex flex-wrap gap-2">
            {COLOUR_PRESETS.map((p) => {
              const on = p.rgb[0] === c.red && p.rgb[1] === c.green && p.rgb[2] === c.blue;
              return (
                <button key={p.name} type="button" aria-pressed={on} onClick={() => set({ red: p.rgb[0], green: p.rgb[1], blue: p.rgb[2] })} className={`btn btn-sm ${on ? "btn-primary" : "btn-ghost"}`}>
                  <span aria-hidden className="h-3.5 w-3.5 rounded-sm border border-black/40" style={{ background: toHex(...p.rgb) }} />
                  {p.name}
                </button>
              );
            })}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="xh-colour">Custom colour</label>
              <div className="flex items-center gap-3">
                <input id="xh-colour" type="color" className="h-11 w-16 shrink-0 cursor-pointer rounded-lg border border-line-2 bg-ink p-1" value={toHex(c.red, c.green, c.blue)} onChange={(e) => { const v = fromHex(e.target.value); if (v) set({ red: v[0], green: v[1], blue: v[2] }); }} />
                <span className="mono text-sm text-mute">{c.red}, {c.green}, {c.blue}</span>
              </div>
            </div>
            <Slider id="xh-alpha" label="Opacity" value={c.alpha} min={0} max={255} step={1} onChange={(v) => set({ alpha: v })} hint="255 is fully opaque." />
            <Slider id="xh-r" label="Red" value={c.red} min={0} max={255} step={1} onChange={(v) => set({ red: v })} />
            <Slider id="xh-g" label="Green" value={c.green} min={0} max={255} step={1} onChange={(v) => set({ green: v })} />
            <Slider id="xh-b" label="Blue" value={c.blue} min={0} max={255} step={1} onChange={(v) => set({ blue: v })} />
            <div>
              <label className="label" htmlFor="xh-ocolour">Outline colour</label>
              <div className="flex items-center gap-3">
                <input id="xh-ocolour" type="color" className="h-11 w-16 shrink-0 cursor-pointer rounded-lg border border-line-2 bg-ink p-1" value={toHex(c.outlineRed, c.outlineGreen, c.outlineBlue)} onChange={(e) => { const v = fromHex(e.target.value); if (v) set({ outlineRed: v[0], outlineGreen: v[1], outlineBlue: v[2] }); }} />
                <span className="mono text-sm text-mute">{c.outlineRed}, {c.outlineGreen}, {c.outlineBlue}</span>
              </div>
            </div>
            <Slider id="xh-oalpha" label="Outline opacity" value={c.outlineAlpha} min={0} max={255} step={1} onChange={(v) => set({ outlineAlpha: v })} />
          </div>
        </Section>

        <details className="rounded-xl border border-line bg-ink-2/40 p-4" open={isDynamic}>
          <summary className="min-h-11 cursor-pointer text-sm font-semibold text-silver">Dynamic behaviour and scope dot</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Slider id="xh-spread" label="Dynamic spread limit" value={c.dynamicSpreadLimit} min={0} max={255} step={1} onChange={(v) => set({ dynamicSpreadLimit: v })} hint="Caps how far dynamic styles may open at maximum inaccuracy." />
            <Slider id="xh-splitdist" label="Split distance" value={c.splitDistance} min={0} max={127} step={1} onChange={(v) => set({ splitDistance: v })} hint="Style 2 only." />
            <Slider id="xh-inner" label="Inner split alpha" value={c.innerSplitAlpha} min={0} max={1} step={0.01} onChange={(v) => set({ innerSplitAlpha: v })} hint="Style 2 only." />
            <Slider id="xh-outer" label="Outer split alpha" value={c.outerSplitAlpha} min={0.3} max={1} step={0.01} onChange={(v) => set({ outerSplitAlpha: v })} hint="Style 2 only." />
            <Slider id="xh-ratio" label="Split size ratio" value={c.splitSizeRatio} min={0} max={1} step={0.01} onChange={(v) => set({ splitSizeRatio: v })} hint="Style 2 only." />
            <Slider id="xh-scope" label="Scope dot scale" value={c.scopeDotScale} min={0.1} max={2} step={0.01} onChange={(v) => set({ scopeDotScale: v })} />
            <Toggle id="xh-scopecol" label="Scope dot uses crosshair colour" checked={c.scopeDotUseCrosshairColor} onChange={(v) => set({ scopeDotUseCrosshairColor: v })} />
          </div>
          {!isStyle2 && <p className="hint">Split settings are stored in the share code for every style but only style 2 (Dynamic Cross, Legacy) uses them.</p>}
        </details>

        <Note>
          To use it: copy the share code, open Settings &gt; Crosshair/Scopes in CS2 and paste it into the import field, or paste the console commands into the developer console. Codes that start with CSGO- are no longer accepted by the game.
        </Note>
      </div>
    </div>
  );
}
