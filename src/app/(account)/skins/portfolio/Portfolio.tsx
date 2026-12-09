"use client";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import type { AlertView, HoldingView, ListView } from "@/lib/skins/portfolio";
import type { PortfolioSummary } from "@/lib/skins/fees";
import { steamFeesFromBuyerPrice, steamFeesFromReceived } from "@/lib/skins/fees";

type View = { lists: ListView[]; holdings: HoldingView[]; alerts: AlertView[]; summary: PortfolioSummary };

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const signed = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${usd(Math.abs(c))}`;
const plClass = (c: number | null) => (c === null ? "text-mute" : c > 0 ? "text-[#86efac]" : c < 0 ? "text-[#fca5a5]" : "text-silver");
/** "12.34" → 1234 cents; null for anything that is not a non-negative amount. */
const toCents = (s: string): number | null => { const t = s.trim().replace(/[$,\s]/g, ""); if (!/^\d+(\.\d{1,2})?$/.test(t)) return null; return Math.round(Number(t) * 100); };

async function call(method: string, payload?: unknown, query = ""): Promise<{ ok: true; view: View } | { ok: false; error: string }> {
  try {
    const r = await fetch(`/api/skins/portfolio${query}`, { method, headers: payload ? { "Content-Type": "application/json" } : undefined, body: payload ? JSON.stringify(payload) : undefined });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, view: j as View } : { ok: false, error: j.error ?? "That did not work." };
  } catch { return { ok: false, error: "Network error. Nothing was changed." }; }
}

/** Market name input with suggestions from the cached price list. */
function NameInput({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const [opts, setOpts] = useState<{ name: string; cents: number | null }[]>([]);
  useEffect(() => {
    if (value.trim().length < 2) { setOpts([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => { fetch(`/api/skins/suggest?q=${encodeURIComponent(value.trim())}`, { signal: c.signal }).then((r) => r.json()).then((j) => setOpts(j.items ?? [])).catch(() => {}); }, 200);
    return () => { clearTimeout(t); c.abort(); };
  }, [value]);
  return (
    <>
      <input id={id} className="input w-full" list={`${id}-list`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="AK-47 | Redline (Field-Tested)" autoComplete="off" maxLength={200} required />
      <datalist id={`${id}-list`}>{opts.map((o) => <option key={o.name} value={o.name}>{o.cents !== null ? usd(o.cents) : "no price"}</option>)}</datalist>
    </>
  );
}

function Section({ id, title, children, intro }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="panel mt-6 min-w-0 scroll-mt-24 p-4 md:p-5" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-xl font-bold">{title}</h2>
      {intro && <div className="mt-1 text-sm text-mute">{intro}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ItemName({ name, path }: { name: string; path: string | null }) {
  return path ? <Link href={path} className="break-words text-silver underline-offset-2 hover:underline">{name}</Link> : <span className="break-words text-silver">{name}</span>;
}

export function Portfolio({ initial, emailReady, limits }: { initial: View; emailReady: boolean; limits: { alerts: number } }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (method: string, payload?: unknown, query = "") => {
    setBusy(true); setErr(null);
    const r = await call(method, payload, query);
    setBusy(false);
    if (r.ok) setV(r.view); else setErr(r.error);
    return r.ok;
  };
  const s = v.summary;
  const watch = v.lists.filter((l) => l.kind === "watch");
  const wish = v.lists.filter((l) => l.kind === "wish");
  return (
    <div>
      {err && <p role="alert" className="mt-4 rounded-lg border border-[#7f1d1d] bg-[rgba(239,68,68,.08)] p-3 text-sm text-[#fecaca]">{err}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open: current value" value={usd(s.openValueCents)} hint={`${s.openCount} open entr${s.openCount === 1 ? "y" : "ies"}${s.unpricedOpen ? `, ${s.unpricedOpen} without a price (not counted)` : ""}`} />
        <Stat label="Open: cost" value={usd(s.openCostCents)} hint="What you entered as paid (priced entries)" />
        <Stat label="Unrealized P/L" value={signed(s.unrealizedCents)} cls={plClass(s.unrealizedCents)} hint="Estimate at reference prices, before any selling fees" />
        <Stat label="Realized P/L" value={signed(s.realizedCents)} cls={plClass(s.realizedCents)} hint={`${s.soldCount} sold entr${s.soldCount === 1 ? "y" : "ies"}, from the sale prices you entered`} />
      </div>
      <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Sections">
        {[["portfolio", "Portfolio"], ["wishlist", "Wishlist"], ["watchlist", "Watchlist"], ["alerts", "Price alerts"], ["fees", "Fee calculator"]].map(([h, l]) => <a key={h} href={`#${h}`} className="btn btn-ghost btn-sm">{l}</a>)}
      </nav>

      <Section id="portfolio" title="Portfolio" intro="Your own records: what you bought, for how much and when. Mark an entry sold to move it to realized profit/loss. Unrealized values use today's reference price and ignore selling fees.">
        <HoldingForm busy={busy} onSubmit={(data) => run("POST", { type: "holding", data })} />
        {v.holdings.length === 0 ? <p className="mt-4 text-sm text-mute">No entries yet.</p> : (
          <div className="table-wrap relative mt-4">
            <table className="table">
              <caption className="sr-only">Portfolio entries with cost, reference value and profit or loss</caption>
              <thead><tr><th scope="col">Item</th><th scope="col" className="text-right">Qty</th><th scope="col" className="text-right">Paid each</th><th scope="col" className="text-right">Now / sold each</th><th scope="col" className="text-right">P/L</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{v.holdings.map((h) => <HoldingRow key={h.id} h={h} busy={busy} run={run} />)}</tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="wishlist" title="Wishlist" intro="Items you want, with an optional target price. Turn on an alert to be told when the reference price reaches your target.">
        <ListForm kind="wish" busy={busy} onSubmit={(data) => run("POST", { type: "list", data })} />
        <ListTable rows={wish} busy={busy} run={run} wish />
      </Section>

      <Section id="watchlist" title="Watchlist" intro="Items you want to keep an eye on. Shows the lowest Skinport listing price and the reference (suggested) price side by side.">
        <ListForm kind="watch" busy={busy} onSubmit={(data) => run("POST", { type: "list", data })} />
        <ListTable rows={watch} busy={busy} run={run} />
      </Section>

      <Section id="alerts" title="Price alerts" intro={<>
        Checked after every price refresh (about every 30 minutes) against our cached prices. An alert fires once when its condition becomes true and fires again only after the price has moved back across it (and at most once every 12 hours).
        {" "}{emailReady ? "Alerts with email on are also sent to your verified address." : <>In-app only: to get emails, <Link href="/dashboard?tab=notifications" className="text-blue-2 underline underline-offset-2">verify an email address and allow email notifications</Link>.</>} Up to {limits.alerts} alerts.
      </>}>
        <AlertForm busy={busy} onSubmit={(data) => run("POST", { type: "alert", data })} />
        {v.alerts.length === 0 ? <p className="mt-4 text-sm text-mute">No alerts yet.</p> : (
          <>
            <ul className="mt-4 grid gap-2">
              {v.alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-silver">{a.marketHashName}</p>
                    <p className="text-mute">{describe(a)}{a.lastValueCents !== null ? ` · last checked ${usd(a.lastValueCents)}` : ""}{!a.armed ? " · triggered, waiting for the price to move back" : ""}{!a.active ? " · paused" : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} aria-pressed={a.email} onClick={() => void run("PATCH", { type: "alert", id: a.id, data: { email: !a.email } })}>{a.email ? "Email on" : "Email off"}</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run("PATCH", { type: "alert", id: a.id, data: { active: !a.active } })}>{a.active ? "Pause" : "Resume"}</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run("DELETE", undefined, `?type=alert&id=${a.id}`)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
            {v.alerts.some((a) => a.email) && <button type="button" className="btn btn-ghost btn-sm mt-3" disabled={busy} onClick={() => void run("POST", { type: "alert-emails-off" })}>Stop all price alert emails</button>}
          </>
        )}
      </Section>

      <FeeCalculator />
    </div>
  );
}

function describe(a: AlertView): string {
  if (a.kind === "below") return `Below or at ${usd(a.thresholdUsdCents ?? 0)}`;
  if (a.kind === "above") return `Above or at ${usd(a.thresholdUsdCents ?? 0)}`;
  if (a.kind === "wishlist") return `Wishlist target ${usd(a.thresholdUsdCents ?? 0)} reached`;
  return `${a.direction === "up" ? "Rises" : a.direction === "down" ? "Falls" : "Moves"} by ${a.pct}% or more over ${a.window === "7d" ? "7 days" : "24 hours"}`;
}

function Stat({ label, value, hint, cls = "text-silver" }: { label: string; value: string; hint: string; cls?: string }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
      <p className={`mono mt-1 break-words text-xl font-bold ${cls}`}>{value}</p>
      <p className="mt-1 text-xs text-mute">{hint}</p>
    </div>
  );
}

function ListForm({ kind, busy, onSubmit }: { kind: "watch" | "wish"; busy: boolean; onSubmit: (d: { kind: string; marketHashName: string; targetUsdCents?: number | null }) => Promise<boolean> }) {
  const id = useId();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end" onSubmit={async (e) => {
      e.preventDefault();
      const t = target.trim() ? toCents(target) : null;
      if (target.trim() && !t) { setBad(true); return; }
      setBad(false);
      if (await onSubmit({ kind, marketHashName: name.trim(), ...(kind === "wish" ? { targetUsdCents: t } : {}) })) { setName(""); setTarget(""); }
    }}>
      <div className="min-w-0"><label className="label" htmlFor={`${id}-n`}>Item (exact market name)</label><NameInput id={`${id}-n`} value={name} onChange={setName} /></div>
      {kind === "wish" ? <div><label className="label" htmlFor={`${id}-t`}>Target price (USD, optional)</label><input id={`${id}-t`} className="input w-full" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="25.00" aria-invalid={bad} /></div> : <div className="hidden sm:block" />}
      <button className="btn btn-primary" type="submit" disabled={busy || name.trim().length < 2}>Add</button>
      {bad && <p role="alert" className="text-sm text-danger sm:col-span-3">Enter the target as an amount, e.g. 25 or 25.50.</p>}
    </form>
  );
}

function ListTable({ rows, busy, run, wish = false }: { rows: ListView[]; busy: boolean; run: (m: string, p?: unknown, q?: string) => Promise<boolean>; wish?: boolean }) {
  if (!rows.length) return <p className="mt-4 text-sm text-mute">Nothing here yet.</p>;
  return (
    <div className="table-wrap relative mt-4">
      <table className="table">
        <caption className="sr-only">{wish ? "Wishlist" : "Watchlist"} with lowest listing and reference prices</caption>
        <thead><tr><th scope="col">Item</th><th scope="col" className="text-right">Lowest listing</th><th scope="col" className="text-right">Reference (estimate)</th>{wish && <th scope="col" className="text-right">Target</th>}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td className="min-w-[200px]"><ItemName name={l.marketHashName} path={l.path} /></td>
              <td className="mono whitespace-nowrap text-right">{l.minCents !== null ? usd(l.minCents) : <span className="text-dim">—</span>}</td>
              <td className="mono whitespace-nowrap text-right">{l.priceCents !== null ? usd(l.priceCents) : <span className="text-dim">no price</span>}</td>
              {wish && <td className="mono whitespace-nowrap text-right">{l.targetUsdCents !== null ? <span className={l.reached ? "text-[#86efac]" : ""}>{usd(l.targetUsdCents)}{l.reached ? " ✓ reached" : ""}</span> : <span className="text-dim">none</span>}</td>}
              <td className="whitespace-nowrap text-right">
                {wish && l.targetUsdCents !== null && !l.alertId && <button type="button" className="btn btn-ghost btn-sm mr-1" disabled={busy} onClick={() => void run("POST", { type: "alert", data: { kind: "wishlist", listItemId: l.id, email: false } })}>Alert me</button>}
                {wish && <button type="button" className="btn btn-ghost btn-sm mr-1" disabled={busy} onClick={() => { const t = prompt("New target price in USD (empty to clear)", l.targetUsdCents !== null ? (l.targetUsdCents / 100).toFixed(2) : ""); if (t === null) return; const c = t.trim() ? toCents(t) : null; if (t.trim() && !c) return; void run("PATCH", { type: "list", id: l.id, data: { targetUsdCents: c } }); }}>Target</button>}
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run("DELETE", undefined, `?type=list&id=${l.id}`)}>Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type HoldingData = { marketHashName: string; quantity: number; unitCostUsdCents: number; acquiredAt: string | null; soldAt?: string | null; saleUnitUsdCents?: number | null; saleFeesUsdCents?: number | null };

function HoldingForm({ busy, onSubmit }: { busy: boolean; onSubmit: (d: HoldingData) => Promise<boolean> }) {
  const id = useId();
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [cost, setCost] = useState("");
  const [date, setDate] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  return (
    <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_90px_130px_160px_auto] lg:items-end" onSubmit={async (e) => {
      e.preventDefault();
      const q = Number(qty), c = toCents(cost);
      if (!Number.isInteger(q) || q < 1) return setBad("Quantity must be a whole number of at least 1.");
      if (c === null) return setBad("Enter what you paid per item, e.g. 12.50.");
      setBad(null);
      if (await onSubmit({ marketHashName: name.trim(), quantity: q, unitCostUsdCents: c, acquiredAt: date || null })) { setName(""); setQty("1"); setCost(""); setDate(""); }
    }}>
      <div className="min-w-0 sm:col-span-2 lg:col-span-1"><label className="label" htmlFor={`${id}-n`}>Item (exact market name)</label><NameInput id={`${id}-n`} value={name} onChange={setName} /></div>
      <div><label className="label" htmlFor={`${id}-q`}>Quantity</label><input id={`${id}-q`} className="input w-full" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      <div><label className="label" htmlFor={`${id}-c`}>Paid each (USD)</label><input id={`${id}-c`} className="input w-full" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="12.50" /></div>
      <div><label className="label" htmlFor={`${id}-d`}>Acquired (optional)</label><input id={`${id}-d`} type="date" className="input w-full" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <button className="btn btn-primary" type="submit" disabled={busy || name.trim().length < 2}>Add entry</button>
      {bad && <p role="alert" className="text-sm text-danger sm:col-span-2 lg:col-span-5">{bad}</p>}
    </form>
  );
}

function HoldingRow({ h, busy, run }: { h: HoldingView; busy: boolean; run: (m: string, p?: unknown, q?: string) => Promise<boolean> }) {
  const [selling, setSelling] = useState(false);
  const [price, setPrice] = useState("");
  const [fees, setFees] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const id = useId();
  const base = { marketHashName: h.marketHashName, quantity: h.quantity, unitCostUsdCents: h.unitCostUsdCents, acquiredAt: h.acquiredAt, note: h.note };
  const pl = h.pl.status === "sold" ? h.pl.realizedCents : h.pl.unrealizedCents;
  return (
    <>
      <tr>
        <td className="min-w-[200px]"><ItemName name={h.marketHashName} path={h.path} /><span className="block text-xs text-dim">{h.acquiredAt ? `Acquired ${h.acquiredAt}` : "No date"}{h.soldAt ? ` · sold ${h.soldAt}` : ""}</span></td>
        <td className="mono text-right">{h.quantity}</td>
        <td className="mono whitespace-nowrap text-right">{usd(h.unitCostUsdCents)}</td>
        <td className="mono whitespace-nowrap text-right">{h.soldAt ? <>{usd(h.saleUnitUsdCents ?? 0)} <span className="text-xs text-dim">sold{h.saleFeesUsdCents ? `, fees ${usd(h.saleFeesUsdCents)}` : ""}</span></> : h.priceCents !== null ? <>{usd(h.priceCents)} <span className="text-xs text-dim">ref.</span></> : <span className="text-dim">no price</span>}</td>
        <td className={`mono whitespace-nowrap text-right ${plClass(pl)}`}>{pl === null ? "—" : signed(pl)}<span className="block text-xs text-dim">{h.pl.status === "sold" ? "realized" : "unrealized"}</span></td>
        <td className="whitespace-nowrap text-right">
          {!h.soldAt && <button type="button" className="btn btn-ghost btn-sm mr-1" disabled={busy} aria-expanded={selling} onClick={() => setSelling((x) => !x)}>Mark sold</button>}
          {h.soldAt && <button type="button" className="btn btn-ghost btn-sm mr-1" disabled={busy} onClick={() => void run("PATCH", { type: "holding", id: h.id, data: { ...base, soldAt: null } })}>Undo sale</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Delete this entry?")) void run("DELETE", undefined, `?type=holding&id=${h.id}`); }}>Delete</button>
        </td>
      </tr>
      {selling && (
        <tr>
          <td colSpan={6}>
            <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
              e.preventDefault();
              const p = toCents(price), f = fees.trim() ? toCents(fees) : 0;
              if (p === null || f === null) return;
              if (await run("PATCH", { type: "holding", id: h.id, data: { ...base, soldAt: date, saleUnitUsdCents: p, saleFeesUsdCents: f } })) setSelling(false);
            }}>
              <div><label className="label" htmlFor={`${id}-p`}>Sale price each (USD)</label><input id={`${id}-p`} className="input w-32" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required /></div>
              <div><label className="label" htmlFor={`${id}-f`}>Total fees paid (USD)</label><input id={`${id}-f`} className="input w-32" inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} placeholder="0.00" /></div>
              <div><label className="label" htmlFor={`${id}-d`}>Sold on</label><input id={`${id}-d`} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
              <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>Save sale</button>
            </form>
            <p className="mt-1 text-xs text-dim">If you sold on the Steam Market and entered the buyer&apos;s price, the fee calculator below shows what you received.</p>
          </td>
        </tr>
      )}
    </>
  );
}

function AlertForm({ busy, onSubmit }: { busy: boolean; onSubmit: (d: Record<string, unknown>) => Promise<boolean> }) {
  const id = useId();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"below" | "above" | "change">("below");
  const [amount, setAmount] = useState("");
  const [pct, setPct] = useState("10");
  const [win, setWin] = useState<"24h" | "7d">("24h");
  const [dir, setDir] = useState<"any" | "up" | "down">("any");
  const [email, setEmail] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  return (
    <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" onSubmit={async (e) => {
      e.preventDefault();
      let data: Record<string, unknown>;
      if (kind === "change") {
        const p = Number(pct);
        if (!Number.isFinite(p) || p < 1 || p > 500) return setBad("Percentage must be between 1 and 500.");
        data = { kind, marketHashName: name.trim(), pct: p, window: win, direction: dir, email };
      } else {
        const c = toCents(amount);
        if (!c) return setBad("Enter a price, e.g. 25 or 25.50.");
        data = { kind, marketHashName: name.trim(), thresholdUsdCents: c, email };
      }
      setBad(null);
      if (await onSubmit(data)) { setName(""); setAmount(""); }
    }}>
      <div className="min-w-0 sm:col-span-2"><label className="label" htmlFor={`${id}-n`}>Item (exact market name)</label><NameInput id={`${id}-n`} value={name} onChange={setName} /></div>
      <div><label className="label" htmlFor={`${id}-k`}>When</label>
        <select id={`${id}-k`} className="select w-full" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="below">Price falls to or below</option><option value="above">Price rises to or above</option><option value="change">Price changes by a percentage</option>
        </select>
      </div>
      {kind === "change" ? (
        <div className="grid grid-cols-3 gap-2">
          <div><label className="label" htmlFor={`${id}-p`}>%</label><input id={`${id}-p`} className="input w-full" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${id}-w`}>Over</label><select id={`${id}-w`} className="select w-full" value={win} onChange={(e) => setWin(e.target.value as typeof win)}><option value="24h">24 h</option><option value="7d">7 days</option></select></div>
          <div><label className="label" htmlFor={`${id}-dir`}>Dir.</label><select id={`${id}-dir`} className="select w-full" value={dir} onChange={(e) => setDir(e.target.value as typeof dir)}><option value="any">Any</option><option value="up">Up</option><option value="down">Down</option></select></div>
        </div>
      ) : <div><label className="label" htmlFor={`${id}-a`}>Price (USD)</label><input id={`${id}-a`} className="input w-full" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25.00" /></div>}
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Also email me (needs a verified email address)</label>
      <button className="btn btn-primary" type="submit" disabled={busy || name.trim().length < 2}>Create alert</button>
      {bad && <p role="alert" className="text-sm text-danger sm:col-span-2 lg:col-span-4">{bad}</p>}
      <p className="text-xs text-dim sm:col-span-2 lg:col-span-4">Percentage alerts compare with our recorded daily price from 1 or 7 days ago, so they start working once that history exists.</p>
    </form>
  );
}

/** Steam Community Market fees for CS2 and a note on Skinport. */
function FeeCalculator() {
  const id = useId();
  const [mode, setMode] = useState<"buyer" | "receive">("buyer");
  const [amount, setAmount] = useState("10.00");
  const c = toCents(amount);
  const r = c === null ? null : mode === "buyer" ? steamFeesFromBuyerPrice(c) : steamFeesFromReceived(c);
  return (
    <Section id="fees" title="Market fee calculator" intro="Steam Community Market, CS2: a 5% Steam fee and a 10% CS2 game fee are added on top of what the seller receives (each at least $0.01, rounded down), so the buyer pays about 15% more than the seller gets.">
      <div className="grid gap-3 sm:grid-cols-[200px_200px_minmax(0,1fr)] sm:items-end">
        <div><label className="label" htmlFor={`${id}-m`}>I know</label><select id={`${id}-m`} className="select w-full" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="buyer">What the buyer pays</option><option value="receive">What I want to receive</option></select></div>
        <div><label className="label" htmlFor={`${id}-a`}>Amount (USD)</label><input id={`${id}-a`} className="input w-full" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div aria-live="polite">
          {r ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-dim">Buyer pays</dt><dd className="mono text-silver">{usd(r.buyerPays)}</dd>
              <dt className="text-dim">Steam fee (5%)</dt><dd className="mono">{usd(r.steamFee)}</dd>
              <dt className="text-dim">CS2 game fee (10%)</dt><dd className="mono">{usd(r.gameFee)}</dd>
              <dt className="text-dim">Seller receives</dt><dd className="mono text-silver">{usd(r.sellerReceives)}</dd>
            </dl>
          ) : <p className="text-sm text-mute">{c !== null && mode === "buyer" ? "The lowest possible Steam Market price is $0.03." : "Enter an amount, e.g. 10 or 10.50."}</p>}
        </div>
      </div>
      <p className="mt-3 text-xs text-dim">Steam Market funds stay in your Steam Wallet. Skinport charges sellers its own commission and its listing prices (which we show) are what buyers pay; check <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="underline">skinport.com</a> for its current fee before selling. Fee rules can change; this calculator follows the rules Steam&apos;s own market page uses today. Nothing here guarantees a sale price.</p>
    </Section>
  );
}
