"use client";
import { useState } from "react";
import Keyboard from "./Keyboard";
import { ALL_KEYS, BUY_ITEMS, BUY_PRESET, MAX_ITEMS_PER_KEY, buildBuyBinds, buyCommand, buyItemById, type BuyBindState, type BuyItem } from "./keybinds.logic";
import { Note, Out, Pills, Section, usePersistedState } from "./ui";

const SLUG = "cs2-buy-binds-generator";
const GROUPS: BuyItem["group"][] = ["Rifles", "SMGs", "Heavy", "Pistols", "Grenades", "Gear"];
type Side = "all" | "T" | "CT";

export default function BuyBinds() {
  /** Serialisable state: record of key name to ordered list of buy names. */
  const [wrapped, setWrapped, reset] = usePersistedState<{ map: BuyBindState }>("buybinds", { map: BUY_PRESET });
  const map = wrapped.map;
  const [key, setKey] = useState("KP_HOME");
  const [side, setSide] = useState<Side>("all");
  const chain = map[key] ?? [];
  const setChain = (next: string[]) => {
    const m = { ...map };
    if (next.length) m[key] = next; else delete m[key];
    setWrapped({ map: m });
  };
  const toggle = (id: string) => setChain(chain.includes(id) ? chain.filter((x) => x !== id) : chain.length >= MAX_ITEMS_PER_KEY ? chain : [...chain, id]);
  const lines = buildBuyBinds(map);
  const keyLabel = ALL_KEYS.find((k) => k.id === key);
  const short = (id: string) => { const c = map[id]; return c?.length ? c.map((x) => buyItemById(x)?.label ?? x).join(" + ") : null; };
  return (
    <div className="min-w-0 space-y-6">
      <Section title="Pick a key" eyebrow="Step 1" aside={
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Example layout</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWrapped({ map: {} })}>Clear all</button>
        </div>}>
        <Keyboard name="Numpad, navigation and function keys" selected={key} onSelect={setKey} boundLabel={short} show={{ numpad: true, nav: true }} />
        <div className="mt-3">
          <p className="eyebrow mb-1.5">Function keys</p>
          <div role="group" aria-label="Function keys" className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
            {Array.from({ length: 12 }, (_, i) => `F${i + 1}`).map((f) => (
              <button key={f} type="button" aria-pressed={key === f} aria-label={`${f} key, ${short(f) ? `buys ${short(f)}` : "not bound"}`} onClick={() => setKey(f)} className={`btn btn-sm mono ${key === f ? "btn-primary" : map[f]?.length ? "btn-ghost !border-blue" : "btn-ghost"}`}>{f}</button>
            ))}
          </div>
          <p className="hint">F3, F4, F5 and F10 have default actions in CS2 (autobuy, rebuy, screenshot, quit prompt); binding them here replaces those.</p>
        </div>
      </Section>

      <Section title={`What should ${keyLabel?.id ?? key} buy?`} eyebrow="Step 2" aside={<Pills label="Filter by side" value={side} onChange={setSide} options={[{ value: "all", label: "All" }, { value: "T", label: "T" }, { value: "CT", label: "CT" }]} />}>
        <div aria-live="polite" className="mb-4 rounded-xl border border-line-2 bg-ink-2/60 p-3">
          <p className="label !mb-2">Order on {key} ({chain.length}/{MAX_ITEMS_PER_KEY})</p>
          {chain.length === 0 ? <p className="text-sm text-dim">Nothing yet. Select items below; they are bought in the order you add them.</p> : (
            <ol className="flex flex-wrap gap-2">
              {chain.map((id, i) => (
                <li key={id}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(id)} aria-label={`Remove ${buyItemById(id)?.label} from ${key}`}>
                    <span className="mono text-blue-2">{i + 1}</span>{buyItemById(id)?.label}<span aria-hidden className="text-dim">×</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <p className="mono mt-2 break-all text-xs text-mute">{chain.length ? `bind "${key}" "${buyCommand(chain)}"` : ""}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GROUPS.map((g) => {
            const items = BUY_ITEMS.filter((i) => i.group === g && (side === "all" || i.team === "Both" || i.team === side));
            if (!items.length) return null;
            return (
              <fieldset key={g} className="min-w-0">
                <legend className="eyebrow mb-2">{g}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((i) => {
                    const on = chain.includes(i.id);
                    return (
                      <button key={i.id} type="button" aria-pressed={on} disabled={!on && chain.length >= MAX_ITEMS_PER_KEY} onClick={() => toggle(i.id)} title={`buy ${i.id}`} className={`btn btn-sm ${on ? "btn-primary" : "btn-ghost"}`}>
                        {i.label}{i.team !== "Both" && <span className={`text-[10px] font-bold ${on ? "" : "text-dim"}`}>{i.team}</span>}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      </Section>

      <Section title="Your buy binds" eyebrow="Step 3">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div aria-live="polite"><Out slug={SLUG} label={`Bind commands (${lines.length})`} value={lines.join("\n") || "// No buy binds yet."} rows={12} filename="buybinds.cfg" /></div>
          <div className="space-y-3">
            <Note>A purchase only succeeds if the item is in your current loadout for the side you are on and you can afford it. That is why one key can hold both the T and CT version of a role: the game refuses the one that does not apply.</Note>
            <Note>Buy binds work during buy time inside a buy zone. Since 2 July 2025 they are disabled during the halftime freeze.</Note>
          </div>
        </div>
      </Section>
    </div>
  );
}
