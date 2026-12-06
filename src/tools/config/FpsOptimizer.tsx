"use client";
import { useMemo } from "react";
import { DEFAULT_FPS_INPUT, buildFpsAdvice, type FpsInput, type Impact, type VisualCost } from "./advisor.logic";
import { NumberField } from "@/components/client-ui";
import { Choice, Note, Section, Toggle, useComplete, usePersistedState } from "./ui";
import { downloadText } from "./ui";

const SLUG = "cs2-fps-optimizer";
const IMPACT: Record<Impact, { cls: string; label: string }> = { high: { cls: "badge-ok", label: "High impact" }, medium: { cls: "badge-blue", label: "Medium impact" }, low: { cls: "", label: "Low impact" } };
const COST: Record<VisualCost, string> = { none: "No visual cost", low: "Low visual cost", medium: "Medium visual cost", high: "High visual cost" };
const BOTTLENECK = { gpu: "Likely GPU-limited", cpu: "Likely CPU-limited", mixed: "CPU and GPU roughly balanced" } as const;

export default function FpsOptimizer() {
  /** Serialisable state: `FpsInput`. */
  const [i, setState, reset] = usePersistedState<FpsInput>("fps-optimizer", DEFAULT_FPS_INPUT);
  const set = (patch: Partial<FpsInput>) => setState((p) => ({ ...p, ...patch }));
  const advice = useMemo(() => buildFpsAdvice(i), [i]);
  const done = useComplete(SLUG);
  const exportText = () => {
    const lines = [`CS2 FPS checklist (general guidance, not a benchmark)`, advice.headline, `${BOTTLENECK[advice.bottleneck]} (heuristic)`, "", ...advice.items.map((it, n) => `${n + 1}. [${it.impact} impact, ${it.visualCost} visual cost] ${it.title}\n   ${it.action}`)];
    downloadText("cs2-fps-checklist.txt", lines.join("\n") + "\n");
    done();
  };
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Section title="Your situation" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}>
          <div className="grid gap-4">
            <Choice id="fo-gpu" label="Graphics card class" value={i.gpu} onChange={(v) => set({ gpu: v })} options={[{ value: "integrated", label: "Integrated graphics" }, { value: "entry", label: "Entry-level or older dedicated card" }, { value: "mid", label: "Mid-range dedicated card" }, { value: "high", label: "High-end dedicated card" }]} />
            <Choice id="fo-cpu" label="Processor class" value={i.cpu} onChange={(v) => set({ cpu: v })} options={[{ value: "old", label: "4 cores or fewer, or more than about 6 years old" }, { value: "mid", label: "6 cores, recent" }, { value: "modern", label: "8 or more cores, recent" }]} />
            <Choice id="fo-res" label="Resolution you play at" value={i.resolution} onChange={(v) => set({ resolution: v })} options={[{ value: "below1080", label: "Below 1080p (including stretched 4:3)" }, { value: "1080", label: "1920 × 1080" }, { value: "1440", label: "2560 × 1440" }, { value: "2160", label: "3840 × 2160" }]} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="fo-fps" label="Current average FPS" value={i.avgFps} min={1} max={2000} step={1} onChange={(v) => set({ avgFps: v === "" ? 1 : v })} hint="From the in-game telemetry." />
              <NumberField id="fo-hz" label="Monitor refresh rate" value={i.monitorHz} min={30} max={1000} step={1} onChange={(v) => set({ monitorHz: v === "" ? 60 : v })} suffix="Hz" />
            </div>
            <Choice id="fo-prio" label="Priority" value={i.priority} onChange={(v) => set({ priority: v })} options={[{ value: "fps", label: "Highest frame rate" }, { value: "balanced", label: "Balanced" }, { value: "visibility", label: "Image clarity and visibility" }]} />
            <Toggle id="fo-laptop" label="I play on a laptop" checked={i.laptop} onChange={(v) => set({ laptop: v })} />
          </div>
        </Section>
        <Note tone="warn">General guidance, not a benchmark. Impact labels are relative classes derived from the rules on this page. The only way to know the effect on your PC is to change one setting and compare the in-game frame-time telemetry.</Note>
      </div>

      <div className="min-w-0 space-y-4" aria-live="polite">
        <div className="rounded-xl border border-line-2 bg-ink-2/60 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-blue">{BOTTLENECK[advice.bottleneck]}</span>
            <span className="badge badge-warn">Heuristic</span>
            <span className={`badge ${advice.belowRefresh ? "badge-warn" : "badge-ok"}`}>{advice.belowRefresh ? "Below refresh rate" : "At or above refresh rate"}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-silver">{advice.headline}</p>
          <p className="mt-1 text-sm leading-relaxed text-mute">{advice.bottleneckWhy} This is an estimate from the classes you selected, not a measurement.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-silver">Prioritised checklist ({advice.items.length} steps)</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={exportText}>Download checklist</button>
        </div>
        <ol className="space-y-3">
          {advice.items.map((it, n) => (
            <li key={it.id} className="rounded-xl border border-line bg-ink-2/50 p-4">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <span className="mono flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue/15 text-sm font-bold text-blue-2" aria-hidden>{n + 1}</span>
                <h4 className="min-w-0 flex-1 text-[0.95rem] font-semibold leading-snug text-silver">{it.title}</h4>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className={`badge ${IMPACT[it.impact].cls}`}>{IMPACT[it.impact].label}</span>
                <span className={`badge ${it.visualCost === "high" ? "badge-danger" : it.visualCost === "medium" ? "badge-warn" : ""}`}>{COST[it.visualCost]}</span>
                <span className="badge">{it.kind === "video" ? "Video setting" : "System step"}</span>
              </div>
              <p className="mt-3 text-sm font-medium leading-relaxed text-silver">{it.action}</p>
              <p className="mt-1 text-sm leading-relaxed text-mute">{it.why}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
