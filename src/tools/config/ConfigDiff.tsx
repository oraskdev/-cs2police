"use client";
import { useMemo, useState } from "react";
import { diffConfigs, patchCommands, type DiffStatus } from "./diff.logic";
import { Note, Out, Pills, Toggle } from "./ui";
import { useComplete } from "./ui";

const SLUG = "cs2-config-diff";
const MAX = 200_000;
const BADGE: Record<DiffStatus, { cls: string; label: string; mark: string }> = {
  added: { cls: "badge-ok", label: "Added", mark: "+" },
  removed: { cls: "badge-danger", label: "Removed", mark: "−" },
  changed: { cls: "badge-warn", label: "Changed", mark: "≠" },
  same: { cls: "", label: "Same", mark: "=" },
};
const SAMPLE_A = '// old autoexec\nsensitivity "2.0"\ncl_radar_scale 0.7\nvolume 0.5\nbind "q" "lastinv"\nbind "x" "slot12"\nbind "MOUSE5" "+voicerecord"';
const SAMPLE_B = 'volume 0.50\nsensitivity 1.6\ncl_radar_scale 0.4\nfps_max 400\nbind "Q" "lastinv"\nbind "x" "slot8"\nbind "MOUSE4" "+voicerecord"';
type Filter = "changes" | "all" | DiffStatus;

function FileInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const load = async (f: File | undefined) => { if (f && f.size <= MAX) onChange((await f.text()).slice(0, MAX)); };
  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label className="label !mb-0" htmlFor={id}>{label}</label>
        <label className="btn btn-ghost btn-sm cursor-pointer">
          Open file<input type="file" accept=".cfg,.vcfg,.txt,text/plain" className="sr-only" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      <textarea id={id} className="textarea mono text-sm" rows={10} value={value} onChange={(e) => onChange(e.target.value.slice(0, MAX))} placeholder={'sensitivity 1.25\nbind "q" "lastinv"'} spellCheck={false} />
    </div>
  );
}

export default function ConfigDiff() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [filter, setFilter] = useState<Filter>("changes");
  const [binds, setBinds] = useState(true);
  const done = useComplete(SLUG);
  const ready = a.trim() !== "" && b.trim() !== "";
  const d = useMemo(() => (ready ? diffConfigs(a, b) : null), [a, b, ready]);
  const rows = d ? d.rows.filter((r) => (binds || r.kind !== "bind") && (filter === "all" ? true : filter === "changes" ? r.status !== "same" : r.status === filter)) : [];
  const patch = d ? patchCommands(d) : [];
  return (
    <div className="min-w-0 space-y-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <FileInput id="cd-a" label="Config A (original)" value={a} onChange={setA} />
        <FileInput id="cd-b" label="Config B (new)" value={b} onChange={(v) => { setB(v); if (v.trim() && a.trim()) done(); }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setA(SAMPLE_A); setB(SAMPLE_B); }}>Load an example</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setA(b); setB(a); }} disabled={!ready}>Swap A and B</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setA(""); setB(""); }} disabled={!a && !b}>Clear</button>
        <span className="text-sm text-dim">Files are read in your browser and never uploaded.</span>
      </div>

      {!d && <Note>Paste or open two configs to compare them. Works with autoexec-style .cfg files and CS2&apos;s own .vcfg files (cs2_user_convars and cs2_user_keys).</Note>}

      {d && (
        <div className="space-y-4" aria-live="polite">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["changed", "added", "removed", "same"] as DiffStatus[]).map((k) => (
              <div key={k} className="rounded-xl border border-line bg-ink-2/60 p-3">
                <p className="mono text-2xl font-bold text-silver">{d.counts[k]}</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-mute">{BADGE[k].mark} {BADGE[k].label}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Pills label="Filter rows" value={filter} onChange={setFilter} options={[{ value: "changes", label: "Differences" }, { value: "changed", label: "Changed" }, { value: "added", label: "Added" }, { value: "removed", label: "Removed" }, { value: "all", label: "Everything" }]} />
            <div className="w-full sm:w-auto"><Toggle id="cd-binds" label="Include binds" checked={binds} onChange={setBinds} /></div>
          </div>
          {rows.length === 0 ? (
            <p className="rounded-xl border border-line bg-ink-2/60 p-4 text-sm text-mute">{d.counts.added + d.counts.removed + d.counts.changed === 0 ? "No differences: both configs set the same values and binds." : "No rows match this filter."}</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Differences between config A and config B</caption>
                <thead><tr><th scope="col">Status</th><th scope="col">Type</th><th scope="col">Name / key</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.kind}:${r.key}`}>
                      <td><span className={`badge ${BADGE[r.status].cls}`}><span aria-hidden>{BADGE[r.status].mark}</span>{BADGE[r.status].label}</span></td>
                      <td className="text-mute">{r.kind}</td>
                      <td className="mono break-all font-semibold text-silver">{r.key}</td>
                      <td className="mono break-all">{r.a ?? <span className="text-dim">not set</span>}</td>
                      <td className="mono break-all">{r.b ?? <span className="text-dim">not set</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(d.skippedA > 0 || d.skippedB > 0) && <p className="text-sm text-warn" role="status">Skipped {d.skippedA} line(s) in A and {d.skippedB} in B that are not console commands.</p>}
          {patch.length > 0 && <Out slug={SLUG} label="Commands that turn A into B" value={patch.join("\n")} rows={8} filename="a-to-b.cfg" />}
        </div>
      )}
    </div>
  );
}
