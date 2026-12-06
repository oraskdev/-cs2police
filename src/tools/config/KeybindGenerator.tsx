"use client";
import { useMemo, useState } from "react";
import Keyboard from "./Keyboard";
import { ALL_KEYS, BIND_ACTIONS, DEFAULT_BINDS, actionById, buildBinds, type BindState } from "./keybinds.logic";
import { bindLine } from "./cfg.logic";
import { Note, Out, Section, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-keybind-generator";
const GROUPS = [...new Set(BIND_ACTIONS.map((a) => a.group))];

/** Key → action picker reused by the autoexec builder. */
export function BindEditor({ map, onChange, idPrefix }: { map: BindState; onChange: (next: BindState) => void; idPrefix: string }) {
  const [key, setKey] = useState<string>("w");
  const current = map[key] ?? "";
  const keyDef = ALL_KEYS.find((k) => k.id === key);
  const assign = (actionId: string) => {
    const next = { ...map };
    if (actionId) next[key] = actionId; else delete next[key];
    onChange(next);
  };
  const sharedWith = current ? Object.entries(map).filter(([k, a]) => a === current && k !== key).map(([k]) => k) : [];
  return (
    <div className="min-w-0 space-y-4">
      <Keyboard name="Keyboard and mouse" selected={key} onSelect={setKey} boundLabel={(id) => actionById(map[id] ?? "")?.label ?? null} />
      <div className="grid gap-3 rounded-xl border border-line-2 bg-ink-2/60 p-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="label" htmlFor={`${idPrefix}-key`}>Key</label>
          <select id={`${idPrefix}-key`} className="select mono" value={key} onChange={(e) => setKey(e.target.value)}>
            {ALL_KEYS.map((k) => <option key={k.id} value={k.id}>{k.id}{map[k.id] ? " •" : ""}</option>)}
          </select>
          <p className="hint">Pick a key here or on the keyboard above. A dot marks keys that already have an action.</p>
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${idPrefix}-action`}>Action for {keyDef?.label ?? key}</label>
          <select id={`${idPrefix}-action`} className="select" value={current} onChange={(e) => assign(e.target.value)}>
            <option value="">Not bound</option>
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {BIND_ACTIONS.filter((a) => a.group === g).map((a) => <option key={a.id} value={a.id}>{a.label} ({a.command})</option>)}
              </optgroup>
            ))}
          </select>
          <p className="hint" aria-live="polite">
            {current ? <><span className="mono break-all">{bindLine(key, actionById(current)!.command)}</span>{actionById(current)?.note ? ` · ${actionById(current)!.note}` : ""}{sharedWith.length ? ` · Also on ${sharedWith.join(", ")}.` : ""}</> : "This key will not appear in the output."}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function KeybindGenerator() {
  /** Serialisable state: record of key name to action id. */
  const [wrapped, setWrapped, reset] = usePersistedState<{ map: BindState }>("keybinds", { map: DEFAULT_BINDS });
  const [onlyChanged, setOnlyChanged] = useState(false);
  const map = wrapped.map;
  const built = useMemo(() => {
    const filtered = onlyChanged ? Object.fromEntries(Object.entries(map).filter(([k, a]) => DEFAULT_BINDS[k] !== a)) : map;
    const res = buildBinds(filtered);
    return { lines: res.lines, warnings: buildBinds(map).warnings };
  }, [map, onlyChanged]);
  const unboundDefaults = Object.keys(DEFAULT_BINDS).filter((k) => !map[k]);
  const text = [...(onlyChanged ? unboundDefaults.map((k) => `unbind "${k}"`) : []), ...built.lines].join("\n");
  return (
    <div className="min-w-0 space-y-6">
      <Section title="Choose a key, then an action" eyebrow="Step 1" aside={
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>CS2 defaults</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWrapped({ map: {} })}>Clear all</button>
        </div>}>
        <BindEditor map={map} onChange={(next) => setWrapped({ map: next })} idPrefix="kb" />
      </Section>
      <Section title="Your bind commands" eyebrow="Step 2">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-3" aria-live="polite">
            <Toggle id="kb-changed" label="Only output keys that differ from CS2's defaults" checked={onlyChanged} onChange={setOnlyChanged} />
            <Out slug={SLUG} label={`Bind commands (${built.lines.length})`} value={text || "// No binds selected yet."} rows={12} filename="binds.cfg" />
            {built.warnings.length > 0 && (
              <ul className="space-y-1 text-sm text-warn" role="status">{built.warnings.map((w) => <li key={w}>Check: {w}</li>)}</ul>
            )}
          </div>
          <div className="min-w-0 space-y-3">
            <Note tone="warn">
              Every bind here is one action per key. Since 19 August 2024 CS2 ignores binds that combine more than one movement or attack input, which covers jump-throw scripts and null-movement (&quot;snap tap&quot;) binds, so this generator does not offer them.
            </Note>
            <Note>Key names follow the US layout position of the key. CS2 binds are tied to the physical key, not the printed letter, so a French or German keyboard uses the same names.</Note>
          </div>
        </div>
      </Section>
    </div>
  );
}
