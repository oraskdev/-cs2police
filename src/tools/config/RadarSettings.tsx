"use client";
import { useMemo, useState } from "react";
import { DEFAULT_RADAR, RADAR_PRESETS, RADAR_SPECS, normalizeRadar, radarCommands, radarPreview, type RadarState } from "./radar.logic";
import { Note, Out, Pills, Section, Slider, Stage, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-radar-settings";
const SPOTS = { t: { label: "Bottom edge", x: 50, y: 90 }, mid: { label: "Middle", x: 50, y: 50 }, a: { label: "Top-right corner", x: 82, y: 20 } } as const;
type Spot = keyof typeof SPOTS;

/** Original abstract three-lane layout on a 100×100 field. Not a real map. */
function AbstractMap({ iconR }: { iconR: number }) {
  return (
    <g>
      <rect x="0" y="0" width="100" height="100" rx="3" fill="#0f1826" stroke="#33507d" strokeWidth="0.6" />
      <g fill="#24385a">
        <rect x="6" y="8" width="24" height="20" rx="2" /><rect x="70" y="8" width="24" height="22" rx="2" /><rect x="40" y="80" width="20" height="14" rx="2" />
        <rect x="14" y="28" width="8" height="54" /><rect x="78" y="30" width="8" height="52" /><rect x="46" y="18" width="8" height="62" />
        <rect x="14" y="78" width="72" height="6" /><rect x="22" y="14" width="56" height="6" /><rect x="22" y="48" width="56" height="5" />
      </g>
      <g fontSize="7" fontWeight="700" fill="#6ba6ff" textAnchor="middle" fontFamily="var(--font-mono)">
        <text x="82" y="22">A</text><text x="18" y="21">B</text>
      </g>
      <g>
        <circle cx="50" cy="62" r={iconR} fill="#4ade80" /><circle cx="18" cy="60" r={iconR} fill="#4ade80" /><circle cx="82" cy="44" r={iconR} fill="#4ade80" />
        <rect x={82 - iconR} y={14 - iconR} width={iconR * 2} height={iconR * 2} fill="#ff6b6b" transform={`rotate(45 82 14)`} />
      </g>
    </g>
  );
}

export default function RadarSettings() {
  /** Serialisable state: `RadarState`. */
  const [raw, setState, reset] = usePersistedState<RadarState>("radar", DEFAULT_RADAR);
  const s = useMemo(() => normalizeRadar(raw), [raw]);
  const set = (patch: Partial<RadarState>) => setState((p) => ({ ...p, ...patch }));
  const [spot, setSpot] = useState<Spot>("a");
  const [heading, setHeading] = useState(45);
  const [board, setBoard] = useState(false);
  const p = radarPreview(s, SPOTS[spot], heading, board);
  const half = p.panel / 2;
  const iconR = (3.2 * p.iconScale) / p.mapZoom * 1.6;
  const activePreset = RADAR_PRESETS.find((x) => JSON.stringify(normalizeRadar(x.state)) === JSON.stringify(s))?.id ?? null;
  const label = `Radar schematic: ${p.square ? "square" : "round"} panel at HUD scale ${s.hudScale}, map zoom ${s.scale}, ${s.alwaysCentered ? "centred on the player" : "not centred on the player"}, ${s.rotate ? "map rotates with the player" : "map orientation fixed"}, minimum icon scale ${s.iconScaleMin}.`;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0 space-y-4">
        <Stage caption="Schematic on an invented three-lane layout. Green dots are teammates, the red diamond is an objective marker, the white arrow is you.">
          <svg role="img" aria-label={label} viewBox="0 0 240 240" className="mx-auto block aspect-square w-full max-w-sm">
            <defs>
              <clipPath id="rd-clip">{p.square ? <rect x={120 - half} y={120 - half} width={p.panel} height={p.panel} rx="6" /> : <circle cx="120" cy="120" r={half} />}</clipPath>
            </defs>
            <rect width="240" height="240" fill="#0b111b" />
            <g clipPath="url(#rd-clip)">
              <rect x={120 - half} y={120 - half} width={p.panel} height={p.panel} fill="#142238" fillOpacity={0.25 + p.backgroundAlpha * 0.75} />
              <g transform={`translate(${120 + p.arrowX} ${120 + p.arrowY}) rotate(${p.mapRotation}) scale(${p.mapZoom}) translate(${-SPOTS[spot].x} ${-SPOTS[spot].y})`} style={{ transition: "transform .2s ease" }} opacity={s.mapAdditive ? 1 : 0.85}>
                <AbstractMap iconR={iconR} />
              </g>
              <g transform={`translate(${120 + p.arrowX} ${120 + p.arrowY}) rotate(${p.arrowRotation})`}>
                <path d="M0 -9 L6 7 L0 3 L-6 7 Z" fill="#e6edf7" stroke="#0b111b" strokeWidth="1" transform={`scale(${p.iconScale})`} />
              </g>
            </g>
            {p.square ? <rect x={120 - half} y={120 - half} width={p.panel} height={p.panel} rx="6" fill="none" stroke="#428dff" strokeWidth="1.5" /> : <circle cx="120" cy="120" r={half} fill="none" stroke="#428dff" strokeWidth="1.5" />}
          </svg>
        </Stage>
        <div className="grid gap-3 rounded-xl border border-line bg-ink-2/40 p-3">
          <p className="eyebrow">Preview controls (not part of the output)</p>
          <div><p className="label">Your position</p><Pills label="Player position in the preview" value={spot} onChange={setSpot} options={(Object.keys(SPOTS) as Spot[]).map((k) => ({ value: k, label: SPOTS[k].label }))} /></div>
          <Slider id="rd-heading" label="View direction" unit="°" value={heading} min={0} max={359} step={1} onChange={setHeading} />
          <Toggle id="rd-board" label="Scoreboard open" checked={board} onChange={setBoard} />
        </div>
        <div aria-live="polite"><Out slug={SLUG} label="Console commands" value={radarCommands(s).join("\n")} rows={12} filename="radar.cfg" /></div>
      </div>
      <div className="min-w-0 space-y-6">
        <Section title="Presets" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}>
          <Pills label="Radar presets" value={activePreset} onChange={(id) => { const x = RADAR_PRESETS.find((r) => r.id === id); if (x) setState(x.state); }} options={RADAR_PRESETS.map((r) => ({ value: r.id, label: r.name }))} />
          <p className="hint">{RADAR_PRESETS.find((r) => r.id === activePreset)?.note ?? "Custom settings."} These are starting points, not recommendations from Valve or any player.</p>
        </Section>
        <Section title="Zoom and size">
          <div className="grid gap-4">
            {(["scale", "alternateScale", "iconScaleMin", "hudScale", "backgroundAlpha"] as const).map((k) => {
              const spec = RADAR_SPECS[k];
              return <Slider key={k} id={`rd-${k}`} label={`${spec.label} · ${spec.name}`} value={s[k]} min={spec.min} max={spec.max} step={spec.step} onChange={(v) => set({ [k]: v })} hint={`${spec.help} Range ${spec.min} to ${spec.max}, default ${spec.def}.`} />;
            })}
          </div>
        </Section>
        <Section title="Behaviour">
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle id="rd-centered" label="Always centre on me" checked={s.alwaysCentered} onChange={(v) => set({ alwaysCentered: v })} hint="cl_radar_always_centered. Off lets the map fill the radar near map edges." />
            <Toggle id="rd-rotate" label="Rotate with my view" checked={s.rotate} onChange={(v) => set({ rotate: v })} hint="cl_radar_rotate. Off keeps the map orientation fixed." />
            <Toggle id="rd-dynamic" label="Dynamic zoom" checked={s.dynamicScale} onChange={(v) => set({ dynamicScale: v })} hint="cl_radar_scale_dynamic. Grows or shrinks to include teammates, the bomb and detected enemies. Not shown in the preview." />
            <Toggle id="rd-sqboard" label="Square with scoreboard" checked={s.squareWithScoreboard} onChange={(v) => set({ squareWithScoreboard: v })} hint="cl_radar_square_with_scoreboard." />
            <Toggle id="rd-sqalways" label="Always square" checked={s.squareAlways} onChange={(v) => set({ squareAlways: v })} hint="cl_radar_square_always." />
            <Toggle id="rd-additive" label="Additive map blending" checked={s.mapAdditive} onChange={(v) => set({ mapAdditive: v })} hint="cl_hud_radar_map_additive." />
            <Toggle id="rd-blur" label="Blur radar background" checked={s.blurBackground} onChange={(v) => set({ blurBackground: v })} hint="cl_hud_radar_blur_background. Not shown in the preview." />
          </div>
        </Section>
        <Note>To switch between the main and alternate zoom during a round, bind a key to <span className="mono">toggleradarscale</span>, for example <span className="mono">bind &quot;n&quot; &quot;toggleradarscale&quot;</span>.</Note>
      </div>
    </div>
  );
}
