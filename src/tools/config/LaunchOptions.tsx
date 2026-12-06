"use client";
import { useMemo, useState } from "react";
import { DEFAULT_LAUNCH, LAUNCH_OPTIONS, OBSOLETE_OPTIONS, auditLaunchString, buildLaunchString, toggleLaunch, type LaunchState, type LaunchStatus } from "./launch.logic";
import { NumberField } from "@/components/client-ui";
import { Note, Out, Section, usePersistedState } from "./ui";

const SLUG = "cs2-launch-options";
const STATUS: Record<LaunchStatus | "unknown", { label: string; cls: string }> = {
  works: { label: "Works", cls: "badge-ok" },
  unconfirmed: { label: "Unconfirmed", cls: "badge-warn" },
  obsolete: { label: "Obsolete", cls: "badge-danger" },
  unknown: { label: "Not verified", cls: "" },
};

export default function LaunchOptions() {
  /** Serialisable state: `LaunchState`. */
  const [s, setState, reset] = usePersistedState<LaunchState>("launch", DEFAULT_LAUNCH);
  const [pasted, setPasted] = useState("");
  const out = buildLaunchString(s);
  const audit = useMemo(() => (pasted.trim() ? auditLaunchString(pasted) : []), [pasted]);
  const groups: { status: LaunchStatus; title: string; blurb: string }[] = [
    { status: "works", title: "Options that do something in CS2", blurb: "Documented by Valve or directly observable. Most are conveniences rather than performance settings." },
    { status: "unconfirmed", title: "Accepted, but with no confirmed benefit", blurb: "These are still widely recommended. Valve does not document them for CS2 and we found no reproducible measurement, so treat them as optional and test one at a time." },
  ];
  return (
    <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-6">
          {groups.map((g, gi) => (
            <Section key={g.status} title={g.title} aside={gi === 0 ? <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button> : undefined}>
              <p className="mb-3 text-sm text-mute">{g.blurb}</p>
              <ul className="space-y-2">
                {LAUNCH_OPTIONS.filter((o) => o.status === g.status).map((o) => {
                  const on = s.selected.includes(o.id);
                  return (
                    <li key={o.id} className={`rounded-xl border p-3 transition-colors ${on ? "border-blue bg-blue/5" : "border-line bg-ink-2/50"}`}>
                      <label htmlFor={`lo-${o.id}`} className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                        <input id={`lo-${o.id}`} type="checkbox" checked={on} onChange={() => setState((p) => toggleLaunch(p, o.id))} aria-describedby={`lo-${o.id}-d`} />
                        <span className="mono font-semibold text-silver">{o.id === "res" ? "-w / -h" : o.flag}</span>
                        <span className="min-w-0 flex-1 text-sm text-mute">{o.label}</span>
                        <span className={`badge ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span>
                      </label>
                      <p id={`lo-${o.id}-d`} className="mt-2 text-sm leading-relaxed text-mute">
                        {o.what} <span className="text-silver">Measurable effect:</span> {o.effect}
                        {o.warn && <span className="mt-1 block font-semibold text-warn">Warning: {o.warn}</span>}
                      </p>
                      {on && o.arg && (
                        <div className="mt-3 max-w-xs"><NumberField id={`lo-${o.id}-arg`} label={o.arg.label} value={s.args[o.id] ?? o.arg.def} min={o.arg.min} max={o.arg.max} step={1} onChange={(v) => setState((p) => ({ ...p, args: { ...p.args, [o.id]: v === "" ? o.arg!.def : v } }))} /></div>
                      )}
                      {on && o.id === "res" && (
                        <div className="mt-3 grid max-w-sm grid-cols-2 gap-3">
                          <NumberField id="lo-w" label="Width" value={s.width} min={640} max={7680} step={1} onChange={(v) => setState((p) => ({ ...p, width: v === "" ? 1920 : v }))} />
                          <NumberField id="lo-h" label="Height" value={s.height} min={480} max={4320} step={1} onChange={(v) => setState((p) => ({ ...p, height: v === "" ? 1080 : v }))} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Section>
          ))}
        </div>
        <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div aria-live="polite"><Out slug={SLUG} label="Your launch options" value={out || "(none selected)"} rows={3} /></div>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-mute">
            <li>In your Steam Library, right-click Counter-Strike 2 and choose Properties.</li>
            <li>On the General tab, paste the line into Launch Options.</li>
            <li>Close the window and start the game.</li>
          </ol>
          <Note>Launch options are not a performance tool. Display mode, resolution, refresh rate and the frame cap all have proper controls in Settings &gt; Video; an empty launch-options box is a perfectly good configuration.</Note>
          <Section title="Check a line you already use">
            <label className="label" htmlFor="lo-audit">Paste your current launch options</label>
            <textarea id="lo-audit" className="textarea mono text-sm" rows={2} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="-novid -tickrate 128 -high +cl_updaterate 128" spellCheck={false} maxLength={600} />
            {audit.length > 0 && (
              <ul className="mt-3 space-y-2" aria-live="polite">
                {audit.map((a, i) => (
                  <li key={`${a.token}-${i}`} className="rounded-lg border border-line bg-ink-2/50 p-2.5 text-sm">
                    <span className="mono font-semibold text-silver">{a.token}</span> <span className={`badge ${STATUS[a.status].cls}`}>{STATUS[a.status].label}</span>
                    <span className="mt-1 block text-mute">{a.note}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
      <Section title="CS:GO options that do nothing in CS2" eyebrow="Remove these">
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Obsolete launch options and why they have no effect</caption>
            <thead><tr><th scope="col">Option</th><th scope="col">Why it is obsolete</th></tr></thead>
            <tbody>{OBSOLETE_OPTIONS.map((o) => <tr key={o.flag}><td className="mono whitespace-nowrap font-semibold text-silver">{o.flag}</td><td className="min-w-[16rem] text-mute">{o.why}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
