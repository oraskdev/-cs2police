"use client";
import { useMemo } from "react";
import { DEFAULT_VIEWMODEL, VIEWMODEL_PRESETS, VIEWMODEL_SPECS, matchPreset, normalizeViewmodel, previewPlacement, viewmodelCommands, viewmodelOneLiner, type ViewmodelState } from "./viewmodel.logic";
import { Note, Out, Pills, Section, Slider, Stage, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-viewmodel-generator";

/** Original stylised rifle outline, drawn around its grip at (0, 0) and pointing up-left towards the screen centre. */
function Weapon({ ghost = false }: { ghost?: boolean }) {
  const stroke = ghost ? "#33507d" : "#6ba6ff";
  return (
    <g fill={ghost ? "none" : "#1a2c47"} stroke={stroke} strokeWidth={ghost ? 1 : 1.5} strokeDasharray={ghost ? "3 3" : undefined} strokeLinejoin="round">
      <path d="M-78 -46 L-70 -52 L-8 -18 L6 -24 L22 -10 L60 18 L86 60 L60 72 L34 36 L14 30 L10 52 L-8 50 L-6 22 L-20 10 L-74 -40 Z" />
      {!ghost && <path d="M-60 -40 L-12 -12 M10 -8 L46 20" stroke="#428dff" strokeWidth={1} fill="none" />}
      {!ghost && <path d="M34 36 L70 96 L112 96 L86 60 Z" fill="#142238" />}
    </g>
  );
}

export default function ViewmodelGenerator() {
  /** Serialisable state: { fov, x, y, z, leftHanded }. */
  const [raw, setState, reset] = usePersistedState<ViewmodelState>("viewmodel", DEFAULT_VIEWMODEL);
  const s = useMemo(() => normalizeViewmodel(raw), [raw]);
  const set = (patch: Partial<ViewmodelState>) => setState((p) => ({ ...p, ...patch }));
  const preset = matchPreset(s);
  const place = previewPlacement(s);
  const base = previewPlacement({ ...DEFAULT_VIEWMODEL, leftHanded: s.leftHanded });
  const tf = (p: { cx: number; cy: number; scale: number; mirrored: boolean }) => `translate(${p.cx} ${p.cy}) scale(${p.mirrored ? -p.scale : p.scale} ${p.scale})`;
  const label = `Schematic of the weapon position: field of view ${s.fov}, offset X ${s.x}, offset Y ${s.y}, offset Z ${s.z}, ${s.leftHanded ? "left" : "right"} handed. The dashed outline shows the CS2 default position for comparison.`;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <Stage caption="Schematic, not a game render: it shows the direction and relative amount of each change. The dashed outline is the Desktop default.">
          <svg role="img" aria-label={label} viewBox="0 0 320 180" className="block aspect-video w-full">
            <defs>
              <linearGradient id="vm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0f1826" /><stop offset="1" stopColor="#1a2c47" /></linearGradient>
              <clipPath id="vm-clip"><rect width="320" height="180" /></clipPath>
            </defs>
            <rect width="320" height="180" fill="url(#vm-sky)" />
            <g stroke="#24385a" strokeWidth="1">
              <path d="M0 96 H320" />
              {[-3, -2, -1, 0, 1, 2, 3].map((i) => <path key={i} d={`M${160 + i * 18} 96 L${160 + i * 90} 180`} />)}
              {[108, 126, 152].map((y) => <path key={y} d={`M0 ${y} H320`} />)}
            </g>
            <g stroke="#e6edf7" strokeWidth="1.5"><path d="M160 84 V92 M160 100 V108 M148 96 H156 M164 96 H172" /></g>
            <g clipPath="url(#vm-clip)">
              <g transform={tf(base)}><Weapon ghost /></g>
              <g transform={tf(place)} style={{ transition: "transform .15s ease" }}><Weapon /></g>
            </g>
          </svg>
        </Stage>
        <div aria-live="polite" className="space-y-4">
          <Out slug={SLUG} label="Console commands" value={viewmodelCommands(s).join("\n")} rows={5} filename="viewmodel.cfg" />
          <Out slug={SLUG} label="One line (paste into the console)" value={viewmodelOneLiner(s)} rows={2} />
        </div>
      </div>
      <div className="min-w-0 space-y-6">
        <Section title="Presets" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}>
          <Pills label="Viewmodel presets" value={preset?.id ?? null} onChange={(id) => { const p = VIEWMODEL_PRESETS.find((x) => x.id === id); if (p) set(p.values); }} options={VIEWMODEL_PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
          <p className="hint" aria-live="polite">
            {preset ? `${preset.note}${preset.presetpos ? ` In game this is viewmodel_presetpos ${preset.presetpos}.` : ""}` : "Custom position (does not match a preset)."}
          </p>
        </Section>
        <Section title="Position">
          <div className="grid gap-4">
            {(["fov", "x", "y", "z"] as const).map((k) => {
              const spec = VIEWMODEL_SPECS[k];
              return <Slider key={k} id={`vm-${k}`} label={`${spec.label} · ${spec.name}`} value={s[k]} min={spec.min} max={spec.max} step={spec.step} onChange={(v) => set({ [k]: v })} hint={`${spec.help} Range ${spec.min} to ${spec.max}, default ${spec.def}.`} />;
            })}
            <Toggle id="vm-left" label="Left-handed viewmodel (cl_prefer_lefthanded)" checked={s.leftHanded} onChange={(v) => set({ leftHanded: v })} hint="You can also swap hands mid-round with the switchhands key (default H)." />
          </div>
        </Section>
        <Note>CS2 clamps these cvars to the ranges shown. Values outside them, including CS:GO-era settings such as a viewmodel FOV below 60, are pulled back to the nearest limit.</Note>
      </div>
    </div>
  );
}
