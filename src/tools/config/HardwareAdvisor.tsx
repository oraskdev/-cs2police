"use client";
import { useMemo } from "react";
import { DEFAULT_HARDWARE, HARDWARE_RULES, VALVE_MINIMUM, adviseHardware, type HardwareInput } from "./advisor.logic";
import { Choice, Note, Section, Toggle, useComplete, usePersistedState } from "./ui";
import { downloadText } from "./ui";

const SLUG = "cs2-hardware-settings-advisor";
const n = (list: number[], suffix: string, plus = true) => list.map((v, i) => ({ value: v, label: `${v}${plus && i === list.length - 1 ? "+" : ""} ${suffix}` }));

export default function HardwareAdvisor() {
  /** Serialisable state: `HardwareInput`. */
  const [i, setState, reset] = usePersistedState<HardwareInput>("hardware-advisor", DEFAULT_HARDWARE);
  const set = (patch: Partial<HardwareInput>) => setState((p) => ({ ...p, ...patch }));
  const a = useMemo(() => adviseHardware(i), [i]);
  const done = useComplete(SLUG);
  const all = [...a.settings, ...a.latency];
  const exportText = () => {
    downloadText("cs2-starting-settings.txt", [`CS2 starting settings (rule-based suggestion, not a benchmark)`, `Starting preset: ${a.preset}`, "", ...all.map((s) => `${s.setting}: ${s.value}  [${s.rule}]`), "", ...a.notes].join("\n") + "\n");
    done();
  };
  return (
    <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-4">
          <Section title="Your hardware" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <Choice id="ha-ram" label="System memory (RAM)" value={i.ramGb} onChange={(v) => set({ ramGb: v })} options={n([4, 8, 12, 16, 32], "GB")} />
              <Choice id="ha-cpu" label="CPU hardware threads" value={i.cpuThreads} onChange={(v) => set({ cpuThreads: v })} options={n([2, 4, 6, 8, 12, 16], "threads")} hint="Task Manager > Performance > CPU > Logical processors." />
              <Choice id="ha-vram" label="Graphics card memory (VRAM)" value={i.vramGb} onChange={(v) => set({ vramGb: v })} options={[{ value: 0.5, label: "Less than 1 GB" }, ...n([1, 2, 4, 6, 8, 12], "GB")]} />
              <Choice id="ha-vendor" label="Graphics card brand" value={i.vendor} onChange={(v) => set({ vendor: v })} options={[{ value: "nvidia", label: "NVIDIA" }, { value: "amd", label: "AMD" }, { value: "intel", label: "Intel" }]} />
              <Choice id="ha-res" label="Resolution" value={i.resolution} onChange={(v) => set({ resolution: v })} options={[{ value: "below1080", label: "Below 1080p" }, { value: "1080", label: "1920 × 1080" }, { value: "1440", label: "2560 × 1440" }, { value: "2160", label: "3840 × 2160" }]} />
              <Choice id="ha-hz" label="Monitor refresh rate" value={i.refreshHz} onChange={(v) => set({ refreshHz: v })} options={[60, 75, 120, 144, 165, 240, 360, 480].map((v) => ({ value: v, label: `${v} Hz` }))} />
            </div>
            <div className="mt-4"><Toggle id="ha-vrr" label="Variable-refresh display (G-Sync / FreeSync)" checked={i.vrr} onChange={(v) => set({ vrr: v })} /></div>
          </Section>
          <div className="rounded-xl border border-line bg-ink-2/50 p-4 text-sm">
            <p className="eyebrow">Valve&apos;s published minimum (Steam store)</p>
            <dl className="mt-2 grid gap-1.5 text-mute">
              <div><dt className="inline font-semibold text-silver">OS: </dt><dd className="inline">{VALVE_MINIMUM.os}</dd></div>
              <div><dt className="inline font-semibold text-silver">Processor: </dt><dd className="inline">{VALVE_MINIMUM.cpu}</dd></div>
              <div><dt className="inline font-semibold text-silver">Memory: </dt><dd className="inline">{VALVE_MINIMUM.ramGb} GB RAM</dd></div>
              <div><dt className="inline font-semibold text-silver">Graphics: </dt><dd className="inline">{VALVE_MINIMUM.gpu}</dd></div>
              <div><dt className="inline font-semibold text-silver">Storage: </dt><dd className="inline">{VALVE_MINIMUM.storageGb} GB available space</dd></div>
            </dl>
            <p className="mt-2 text-xs text-dim">Valve lists minimum requirements only; it does not publish a recommended specification.</p>
          </div>
        </div>

        <div className="min-w-0 space-y-4" aria-live="polite">
          <div className="rounded-xl border border-line-2 bg-ink-2/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${a.meetsMinimum ? "badge-ok" : "badge-danger"}`}>{a.meetsMinimum ? "Meets Valve's minimum" : "Below Valve's minimum"}</span>
              <span className="badge badge-warn">Heuristic</span>
            </div>
            <p className="mt-3 text-sm text-mute">Suggested starting preset</p>
            <p className="display text-3xl font-bold text-silver">{a.preset}</p>
            <p className="mt-1 text-sm text-mute">Tier {a.tier} of 3, from rule R2. Apply the preset in Advanced Video, then adjust the individual settings below.</p>
            {a.shortfalls.length > 0 && <ul className="mt-3 space-y-1 text-sm text-danger" role="alert">{a.shortfalls.map((x) => <li key={x}>{x}</li>)}</ul>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-silver">Setting by setting</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={exportText}>Download as text</button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Suggested starting value and reasoning for each video setting</caption>
              <thead><tr><th scope="col">Setting</th><th scope="col">Start with</th><th scope="col">Why</th><th scope="col">Rule</th></tr></thead>
              <tbody>
                {all.map((s) => (
                  <tr key={s.setting}>
                    <td className="font-semibold text-silver">{s.setting}</td>
                    <td className="mono text-blue-2">{s.value}</td>
                    <td className="min-w-[14rem] text-mute">{s.reason}</td>
                    <td className="mono text-xs text-dim">{s.rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.notes.map((x) => <Note key={x} tone="warn">{x}</Note>)}
          <Note>These are starting points produced by fixed rules, not measured results for your exact parts. Use the in-game telemetry (Settings &gt; Game &gt; Telemetry) to check frame time after each change.</Note>
        </div>
      </div>

      <Section title="The rules this advisor uses" eyebrow="Transparent by design">
        <ol className="grid gap-2 text-sm text-mute sm:grid-cols-2">
          {HARDWARE_RULES.map((r) => <li key={r.id} className="rounded-lg border border-line bg-ink-2/40 p-3"><span className="mono mr-2 font-bold text-blue-2">{r.id}</span>{r.rule}</li>)}
        </ol>
      </Section>
    </div>
  );
}
