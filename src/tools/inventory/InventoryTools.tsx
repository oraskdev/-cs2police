"use client";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LookupPending } from "@/components/LookupPending";
import { track } from "@/components/client-ui";
import { ESTIMATE_LABEL, fmtUsd, type InventoryErr, type InventoryItem, type InventoryOk, type InventoryResult } from "./shared";
import { ItemImage as Icon, ItemDetails } from "./ItemDetails";
import { inventoryCopy } from "./input";
import { ValueChart } from "@/components/skins/ValueChart";

type HistoryPoint = { at: string; totalUsdCents: number; itemCount: number; pricedCount: number; source: string };

type BoardStatus = { listed: boolean; hidden: boolean; excluded: boolean; excludedBy: "self" | "staff" | null; totalUsdCents: number | null; minUsdCents: number };
type Payload = {
  steamId: string;
  profile: { personaName: string; avatar: string | null; profileUrl: string } | null;
  inventory: InventoryResult;
  viewer: { signedIn: boolean; self: boolean; leaderboard: BoardStatus | null };
  history?: HistoryPoint[];
};

const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";

async function fetchInventory(input: string): Promise<{ ok: true; data: Payload } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: j as Payload };
    return { ok: false, error: res.status === 404 && !j.code && j.error === "Not found" ? "The inventory tools are switched off right now. Nothing was looked up." : j.error ?? "Lookup failed." };
  } catch {
    return { ok: false, error: "Network error. Nothing was looked up. Check your connection and try again." };
  }
}

function useInventory(tool: string) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [imported, setImported] = useState(false);
  const importer = useRef<((raw: string) => void) | null>(null);
  function pasteInventory(event: React.ClipboardEvent<HTMLInputElement>) {
    const raw = event.clipboardData.getData("text");
    if (!/^\s*(?:Pretty[- ]print\s*)?(?:\{|\[\s*\{)/i.test(raw)) return;
    event.preventDefault();
    if (busy || !importer.current) return;
    setError(null);
    openImportPanel();
    importer.current(raw);
  }

  async function run(value: string) {
    if (!value.trim() || busy) return;
    setBusy(true); setError(null); setData(null); setImported(false);
    const r = await fetchInventory(value.trim());
    setBusy(false);
    if (r.ok) { setData(r.data); if (r.data.inventory.ok) track("tool_complete", tool); } else setError(r.error);
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("q");
    if (q) { setInput(q); void run(q); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { input, setInput, busy, error, data, setData, run, importer, pasteInventory, imported, setImported };
}

function Form({ s, cta }: { s: ReturnType<typeof useInventory>; cta: string }) {
  const id = useId();
  return (
    <form onSubmit={(e) => { e.preventDefault(); void s.run(s.input); }} noValidate>
      <label htmlFor={id} className="label">Steam profile, inventory URL or SteamID64</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id={id} onPaste={s.pasteInventory} className="input mono min-w-0 flex-1" value={s.input} onChange={(e) => s.setInput(e.target.value)} placeholder="https://steamcommunity.com/profiles/7656119…" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!!s.error} aria-describedby={`${id}-msg`} maxLength={200} />
        <button className="btn btn-primary" type="submit" disabled={s.busy || !s.input.trim()} aria-busy={s.busy}>{cta}</button>
      </div>
      <p id={`${id}-msg`} className={`mt-2 text-sm ${s.error ? "text-danger" : "text-dim"}`} role={s.error ? "alert" : undefined}>
        {s.error ?? "Only public inventories can be read. A public inventory valued here can appear on the public leaderboard; owners can remove their account at any time. We never ask for a password, a trade link or Steam Guard codes."}
      </p>
      <button type="button" className="mt-2 text-sm text-blue-2 underline" onClick={openImportPanel}>Value a Steam file or paste inventory data</button>
    </form>
  );
}

function Attribution() {
  return (
    <p className="mt-4 text-sm font-semibold text-silver">
      Prices: <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="text-blue-2 underline underline-offset-2">Skinport</a>
    </p>
  );
}

const ERROR_TITLE: Record<InventoryErr["state"], string> = {
  private: "Inventory not available",
  steam_error: "Read this inventory from Steam",
  empty: "No CS2 items",
  no_prices: "Prices unavailable",
};

function ErrorState({ p }: { p: Payload & { inventory: InventoryErr } }) {
  const i = p.inventory;
  return (
    <div role="status" className="rounded-xl border border-dashed border-line-2 p-5">
      <p className="display text-lg font-semibold">{ERROR_TITLE[i.state]}</p>
      <p className="mt-1 text-sm text-mute">{i.state === "steam_error"
        ? (i.rateLimited ? "Steam is limiting automatic requests from CS2Police." : "CS2Police could not fetch this inventory from Steam.")
        : i.message}</p>

      {i.state === "private" && <p className="mt-2 text-sm text-mute">If this is your account: on Steam open Edit Profile, then Privacy Settings, and set both “My profile” and “Inventory” to Public. Changes can take a few minutes to reach Steam’s API.</p>}
      <p className="mt-2 text-xs text-dim">SteamID: <span className="mono break-all">{p.steamId}</span></p>
    </div>
  );
}

function Who({ p }: { p: Payload }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {p.profile?.avatar ? <img src={p.profile.avatar} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg border border-line-2" /> : <div className="h-12 w-12 shrink-0 rounded-lg border border-line-2 bg-ink" aria-hidden="true" />}
      <div className="min-w-0">
        <p className="display break-words text-xl font-bold">{p.profile?.personaName ?? "Steam account"}</p>
        <p className="mono break-all text-xs text-mute">{p.steamId}</p>
      </div>
    </div>
  );
}

function Notes({ i }: { i: InventoryOk }) {
  return (
    <>
      {i.pricesStale && <p role="status" className="mt-4 rounded-lg border border-[#7a5b10] bg-[rgba(251,191,36,.07)] p-3 text-sm text-[#fde68a]">The price list is more than six hours old. Last update {fmtWhen(i.priceAsOf)}.</p>}
      {i.truncated && <p role="status" className="mt-4 rounded-lg border border-[#7a5b10] bg-[rgba(251,191,36,.07)] p-3 text-sm text-[#fde68a]">Steam returned a partial inventory. The estimate covers the items included in this response.</p>}
      <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div className="flex flex-wrap gap-x-2"><dt className="text-dim">Inventory fetched</dt><dd className="text-silver">{fmtWhen(i.fetchedAt)}{i.fromCache ? " (cached)" : ""}</dd></div>
        <div className="flex flex-wrap gap-x-2"><dt className="text-dim">Prices as of</dt><dd className="text-silver">{fmtWhen(i.priceAsOf)}</dd></div>
        <div className="flex flex-wrap gap-x-2"><dt className="text-dim">Inventory source</dt><dd className="text-silver">{i.source === "import" ? "Imported by you (JSON you copied from your public Steam inventory page; not fetched or verified by us)" : i.source === "steam_api" ? "Steam Web API (IEconService)" : i.source === "steamwebapi" ? "Public Steam inventory, read through SteamWebAPI.com" : "Steam Community inventory"}</dd></div>
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-mute">{ESTIMATE_LABEL}</p>
      <Attribution />
    </>
  );
}

/** Leaderboard controls. Only the signed-in owner of the account that was just valued gets buttons. */
function BoardControls({ p, onChange }: { p: Payload; onChange: (s: BoardStatus) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const b = p.viewer.leaderboard;
  if (!p.viewer.self || !b) {
    return (
      <p className="mt-5 border-t border-line pt-4 text-sm text-mute">
        Public profiles with a public CS2 inventory above a minimum value appear on the <Link href="/inventory-leaderboard" className="text-blue-2 underline underline-offset-2">inventory leaderboard</Link>. If this is your account you can <Link href="/inventory-leaderboard#remove" className="text-blue-2 underline underline-offset-2">remove it</Link> at any time{p.viewer.signedIn ? "" : <> (<Link href="/signin?next=/inventory-leaderboard" rel="nofollow" className="text-blue-2 underline underline-offset-2">sign in with Steam</Link> for one-click removal)</>}.
      </p>
    );
  }
  async function send(method: "POST" | "DELETE") {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/inventory/leaderboard", { method });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.status) onChange(j.status as BoardStatus); else setErr(j.error ?? "That did not work. Please try again.");
    } catch { setErr("Network error. Nothing was changed."); }
    setBusy(false);
  }
  return (
    <div className="mt-5 rounded-xl border border-line-2 p-4">
      <p className="display font-semibold">Public leaderboard</p>
      {b.excluded ? (
        <>
          <p className="mt-1 text-sm text-mute">{b.excludedBy === "self" ? "You removed your account from the leaderboard. It is not listed and will not be added again unless you re-enable it." : "This account is excluded from the leaderboard by the site team."}</p>
          {b.excludedBy === "self" && <div className="mt-3"><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void send("POST")}>{busy ? "Working…" : "List my account again"}</button></div>}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-mute">{b.listed ? "Your account is listed on the public leaderboard." : b.hidden ? "Your account is currently hidden from the leaderboard by the site team." : `Your account is not listed. Accounts appear when the profile and inventory are public and the estimated value is at least ${fmtUsd(b.minUsdCents)}.`} You can remove it for good with one click; setting your Steam inventory to private also takes it off at the next refresh.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void send("DELETE")}>{busy ? "Working…" : "Remove my account from the leaderboard"}</button>
            <Link href="/inventory-leaderboard" className="btn btn-ghost btn-sm">View leaderboard</Link>
          </div>
        </>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}


/** Value history of this account: automatic valuations (and, for the signed-in owner, their own imports). */
function History({ points, imported }: { points: HistoryPoint[]; imported: boolean }) {
  const hid = useId();
  return (
    <section className="mt-6" aria-labelledby={hid}>
      <h3 id={hid} className="display text-lg font-semibold">Value history</h3>
      {points.length ? (
        <div className="mt-3 rounded-xl border border-line p-3">
          <ValueChart label="Estimated inventory value (USD)" points={points.map((h) => ({ t: h.at, v: h.totalUsdCents, note: h.source === "import" ? "imported by you" : undefined }))} />
          <p className="mt-2 text-xs text-mute">Each point is one valuation with the prices of that moment, so changes mix price moves and items bought or sold. Estimates, not offers.</p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-mute">{imported ? "Sign in with Steam to keep a private history of your imports." : "No earlier valuations recorded for this account yet. History starts with this valuation."}</p>
      )}
    </section>
  );
}

function openImportPanel() {
  const panel = document.querySelector<HTMLDetailsElement>("[data-inventory-import]");
  if (panel) {
    panel.open = true;
    panel.scrollIntoView({ block: "start" });
    panel.querySelector("summary")?.focus({ preventScroll: true });
  }
}

function SnapshotNote({ i }: { i: InventoryOk }) {
  if (!i.refreshFailed) return null;
  return <div role="status" className="mt-3 rounded-xl border border-amber-400/40 p-3 text-sm text-amber-200">
    Steam could not refresh this account. The estimate uses items from {fmtWhen(i.fetchedAt)} and prices from {fmtWhen(i.priceAsOf)}.
    <button className="mt-2 block text-blue-2 underline" type="button" onClick={openImportPanel}>Value a newer copy from Steam</button>
  </div>;
}

function ValueSummary({ p, i }: { p: Payload; i: InventoryOk }) {
  const [selected, select] = useState<InventoryItem | null>(null);
  const top = i.items.filter(item => item.status === "priced").slice(0, 12);
  const cell = "rounded-xl border border-line p-3";
  return (
    <>
      {i.source === "import" ? <p className="badge">Imported by you</p> : <Who p={p} />}
      <SnapshotNote i={i} />
      <div className="mt-5 rounded-xl border border-[#2f5fae] bg-[rgba(66,141,255,.08)] p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-dim">{i.truncated ? "Partial estimated value" : "Total estimated value"}</p>
        <p className="mono mt-1 break-words text-3xl font-bold text-silver sm:text-4xl">{i.pricedCount ? fmtUsd(i.totalUsdCents) : "No priced items"}</p>
        <p className="mt-1 text-xs text-mute">USD, sum of {i.pricedCount.toLocaleString("en-US")} priced item{i.pricedCount === 1 ? "" : "s"}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={cell}><p className="text-xs font-semibold uppercase tracking-wider text-dim">Items counted</p><p className="mono mt-1 text-2xl font-bold">{i.itemCount.toLocaleString("en-US")}</p></div>
        <div className={cell}><p className="text-xs font-semibold uppercase tracking-wider text-dim">Priced</p><p className="mono mt-1 text-2xl font-bold">{i.pricedCount.toLocaleString("en-US")}</p></div>
        <div className={cell}><p className="text-xs font-semibold uppercase tracking-wider text-dim">No price</p><p className="mono mt-1 text-2xl font-bold">{i.unpricedCount.toLocaleString("en-US")}</p><p className="text-xs text-mute">Marketable, not listed on Skinport</p></div>
        <div className={cell}><p className="text-xs font-semibold uppercase tracking-wider text-dim">Not marketable</p><p className="mono mt-1 text-2xl font-bold">{i.nonMarketableCount.toLocaleString("en-US")}</p><p className="text-xs text-mute">Medals, coins and similar: not valued</p></div>
      </div>

      <h3 className="display mt-6 text-lg font-semibold">Most valuable items</h3>
      {top.length === 0 ? <p className="mt-2 text-sm text-mute">None of the items in this inventory has a price on Skinport.</p> : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {top.map((t) => (
            <li key={t.marketHashName ?? t.name}><button type="button" aria-haspopup="dialog" className="flex h-full w-full min-w-0 items-center gap-3 rounded-xl border border-line p-2.5 text-left hover:border-blue-2" onClick={() => select(t)}>
              <Icon icon={t.icon} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-silver">{t.name}</p>
                <p className="mono text-xs text-mute">{t.count > 1 ? `${t.count} × ${fmtUsd(t.priceCents!)} = ` : ""}{fmtUsd(t.totalCents!)}</p>
              </div>
              <span aria-hidden="true" className="text-blue-2">›</span>
            </button></li>
          ))}
        </ul>
      )}

      {selected && <ItemDetails item={selected} close={() => select(null)} refresh={i?.source === "import" ? undefined : openImportPanel} />}
      <h3 className="display mt-6 text-lg font-semibold">Breakdown by type</h3>
      <div className="table-wrap mt-3">
        <table className="table">
          <caption className="sr-only">Item count and estimated value by item type</caption>
          <thead><tr><th scope="col">Type</th><th scope="col" className="text-right">Items</th><th scope="col" className="text-right">Value</th></tr></thead>
          <tbody>{i.byType.map((t) => <tr key={t.type}><td>{t.type}</td><td className="mono text-right">{t.count.toLocaleString("en-US")}</td><td className="mono text-right">{t.usdCents > 0 ? fmtUsd(t.usdCents) : <span className="text-dim">No priced items</span>}</td></tr>)}</tbody>
        </table>
      </div>

      <Notes i={i} />
      <History points={p.history ?? []} imported={i.source === "import"} />
      {i.source !== "import" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/cs2-inventory-lookup?q=${p.steamId}`} className="btn btn-ghost" rel="nofollow">See every item</Link>
          {p.profile && <a href={`${p.profile.profileUrl}/inventory/#730`} target="_blank" rel="noopener nofollow" className="btn btn-ghost">Open on Steam</a>}
        </div>
      )}
    </>
  );
}

export function InventoryValue() {
  const s = useInventory("cs2-inventory-value");
  const p = s.data;
  const i = p?.inventory;
  return (
    <div>
      <Form s={s} cta="Check inventory value" />
      <p className="mt-3 text-sm text-mute"><Link className="text-blue-2 underline" href="/dashboard">Check my connected account</Link> · <Link className="text-blue-2 underline" href="/guides/csgo-inventory-worth">How to value an old CS:GO inventory</Link></p>
      {s.busy && <LookupPending label="Reading inventory…" />}
      {!s.imported && p && i && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          {!i.ok ? <ErrorState p={{ ...p, inventory: i }} /> : (
            <div className="rise">
              <ValueSummary p={p} i={i} />
              <BoardControls p={p} onChange={(st) => s.setData({ ...p, viewer: { ...p.viewer, leaderboard: st } })} />
            </div>
          )}
        </div>
      )}
      <ImportPanel onResult={s.setImported} importer={s.importer} key={p?.steamId ?? "manual"} defaultSteamId={p?.steamId ?? null} open={!!i && !i.ok && i.state === "steam_error"} />
    </div>
  );
}

type ImportPayload = { inventory: InventoryOk; saved: boolean; reason: string | null; history: HistoryPoint[]; viewer: { signedIn: boolean; steamId: string | null } };

/**
 * Manual import: the visitor opens their own public inventory JSON on steamcommunity.com in their own browser and
 * pastes it (or uploads the saved file). Nothing is fetched from Steam by us.
 */
export function ImportPanel({ defaultSteamId, open, importer, onResult }: { onResult: (ok: boolean) => void; defaultSteamId: string | null; open: boolean; importer: React.MutableRefObject<((raw: string) => void) | null> }) {
  const id = useId();
  const resultPanel = useRef<HTMLDivElement>(null);
  const helperPending = useRef(false);
  const [sid, setSid] = useState(defaultSteamId ?? "");
  const [clipboardHelp, setClipboardHelp] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<ImportPayload | null>(null);
  useEffect(() => { if (defaultSteamId) setSid(defaultSteamId); }, [defaultSteamId]);
  const helper = useRef<HTMLButtonElement>(null);
  const [hasHelper, setHasHelper] = useState(false);
  const [reading, setReading] = useState(false);
  const [allItems, showAllItems] = useState(false);
  const [selectedItem, selectItem] = useState<InventoryItem | null>(null);
  useEffect(() => {
    const detect = () => setHasHelper(document.documentElement.dataset.cs2pInventory === "1");
    detect();
    const observer = new MutationObserver(detect);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-cs2p-inventory"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!reading) return;
    const timer = window.setTimeout(() => {
      helperPending.current = false;
      setReading(false);
      setError("The helper did not answer. Open Steam below and copy the inventory instead.");
    }, 85000);
    return () => clearTimeout(timer);
  }, [reading]);
  useEffect(() => {
    if (res) resultPanel.current?.scrollIntoView({ block: "start" });
  }, [res]);
  useEffect(() => {
    importer.current = (raw) => { void submit(raw); };
    return () => { importer.current = null; };
  });
  const valid = /^7656119\d{10}$/.test(sid.trim());
  const url = valid ? `https://steamcommunity.com/inventory/${sid.trim()}/730/2?l=english&count=2000` : null;
  async function submit(raw: string) {
    if (!raw.trim() || busy) return;
    if (new Blob([raw]).size > 12 * 1024 * 1024) { setError("Inventory data exceeds 12 MB."); return; }
    const copy = inventoryCopy(raw);
    if (!copy) {
      setError("No complete CS2 inventory found. Open the Steam data page, select all and copy it, or upload the downloaded JSON file.");
      setClipboardHelp(true);
      return;
    }
    setBusy(true); setError(null); setRes(null); onResult(false); showAllItems(false); selectItem(null);
    try {
      const r = await fetch("/api/inventory/import", { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(valid ? { "x-inventory-account": sid.trim() } : {}) }, body: copy });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.inventory?.ok) { setRes(j as ImportPayload); onResult(true); track("tool_complete", "cs2-inventory-import"); } else setError(j.error ?? "Import failed.");
    } catch { setError("Network error. Nothing was imported."); }
    setBusy(false);
  }
  useEffect(() => {
    const button = helper.current;
    if (!button) return;
    const receive = (event: Event) => {
      helperPending.current = false;
      setReading(false);
      try {
        const result = JSON.parse((event as CustomEvent<string>).detail);
        if (typeof result.raw === "string") void submit(result.raw);
        else setError(result.error || "Steam did not return this inventory.");
      } catch { setError("The helper returned an unreadable inventory."); }
    };
    button.addEventListener("cs2p-inventory-result", receive);
    return () => button.removeEventListener("cs2p-inventory-result", receive);
  });
  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 12 * 1024 * 1024) { setError("That file is too large (limit 12 MB)."); return; }
    const t = await f.text();
    setText(t.length > 200_000 ? "" : t);
    await submit(t);
  }
  const p: Payload | null = res ? { steamId: res.inventory.steamId, profile: null, inventory: res.inventory, viewer: { signedIn: res.viewer.signedIn, self: false, leaderboard: null }, history: res.history } : null;
  return (
    <details data-inventory-import className="mt-4 scroll-mt-28 rounded-xl border border-line-2 p-4" open={open || undefined}>
      <summary className="display cursor-pointer font-semibold">{res ? "Imported inventory" : open ? "Get your estimate from Steam data" : "Value a copy of the Steam inventory"}</summary>
      <div className="mt-3 grid gap-3 text-sm text-mute">
        {!defaultSteamId && <label>SteamID64<input className="input mono mt-1" value={sid} onChange={(e) => setSid(e.target.value)} inputMode="numeric" maxLength={17} /></label>}
        {hasHelper && valid && <button ref={helper} data-read-steam-inventory={sid.trim()} type="button" className="btn btn-primary" disabled={busy || reading} onClick={() => { helperPending.current = true; setTimeout(() => { if (helperPending.current) setReading(true); }, 0); setError(null); }}>{reading ? "Reading Steam…" : "Read with my Chrome helper"}</button>}
        <p>{url ? "Open Steam below. Select all the text on the data page, copy it, then return and tap Paste and value. If Steam downloads a file, use Upload instead." : "Enter a SteamID64 above to open Steam’s public data page, or upload a saved inventory file."}</p>
        <div className="flex flex-wrap gap-2">
          {url && <a className="btn btn-primary" href={url} target="_blank" rel="noopener nofollow">1. Open inventory on Steam</a>}
          <button className="btn btn-primary" type="button" disabled={busy} onClick={async () => {
            try {
              const copied = await navigator.clipboard.readText();
              if (copied.trim()) await submit(copied);
              else setClipboardHelp(true);
            } catch { setClipboardHelp(true); }
          }}>2. Paste and value</button>
        </div>
        {!hasHelper && <p className="text-xs">On desktop Chrome, the <Link className="text-blue-2 underline" href="/chrome-extension">inventory helper</Link> can read directly from Steam.</p>}
        {busy && <p role="status">Matching your items to Skinport prices…</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        {clipboardHelp && <p role="status">Paste into the box below or choose the inventory file from your device.</p>}
        <form onSubmit={(e) => { e.preventDefault(); void submit(text); }}>
          <label htmlFor={`${id}-json`} className="label">Inventory JSON · large pastes are priced automatically</label>
          <textarea id={`${id}-json`} className="input mono h-28 w-full text-xs" value={text} onPaste={(e) => {
            const raw = e.clipboardData.getData("text");
            if (raw.length > 200_000) { e.preventDefault(); void submit(raw); }
          }} onChange={(e) => setText(e.target.value)} placeholder='{"assets":[…],"descriptions":[…],"total_inventory_count":…}' spellCheck={false} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" type="submit" disabled={busy || !text.trim()}>{busy ? "Valuing…" : "Value pasted JSON"}</button>
            <label className="btn btn-ghost cursor-pointer">Upload .json<input type="file" accept="application/json,.json,.txt" className="sr-only" onChange={(e) => {void onFile(e.target.files?.[0]); e.target.value="";}} /></label>
          </div>
        </form>
        <p className="text-xs text-dim">Signed in with Steam: the valuation is saved to your private value history (only you see imported points). Not signed in: a one-off valuation, nothing is stored. Imported values never appear on the public leaderboard, because we cannot verify a pasted file. Limit 12 MB.</p>
      </div>
      {p && res && (
        <div ref={resultPanel} className="mt-5 scroll-mt-28 border-t border-line pt-5" aria-live="polite">
          <p role="status" className="mb-2 text-sm text-mute">{res.saved ? "Saved to your private history." : res.viewer.signedIn ? res.reason : "One-time estimate · visible only to you"}</p>
          <ValueSummary p={p} i={res.inventory} />
          <button type="button" className="btn btn-ghost mt-4" aria-expanded={allItems} onClick={() => showAllItems(!allItems)}>{allItems ? "Hide full item list" : "See every imported item"}</button>
          {allItems && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{res.inventory.items.map(item => <li key={(item.marketHashName ?? item.name) + item.status}><button type="button" aria-haspopup="dialog" className="flex items-center gap-2 text-left text-blue-2" onClick={() => selectItem(item)}><Icon icon={item.icon} size={36} />{item.marketHashName ?? item.name}</button></li>)}</ul>}
          {selectedItem && <ItemDetails item={selectedItem} close={() => selectItem(null)} />}
        </div>
      )}
    </details>
  );
}

type SortKey = "name" | "type" | "count" | "price" | "total";
const STATUS_TEXT: Record<InventoryItem["status"], string> = { priced: "", unpriced: "No price", not_marketable: "Not marketable" };

export function sortItems(items: InventoryItem[], key: SortKey, dir: 1 | -1): InventoryItem[] {
  const val = (i: InventoryItem): string | number => key === "name" ? i.name.toLowerCase() : key === "type" ? i.type.toLowerCase() : key === "count" ? i.count : key === "price" ? i.priceCents ?? -1 : i.totalCents ?? -1;
  return [...items].sort((a, b) => { const x = val(a), y = val(b); return x === y ? a.name.localeCompare(b.name) : (x < y ? -1 : 1) * dir; });
}

export function InventoryLookup() {
  const s = useInventory("cs2-inventory-lookup");
  const [selected, select] = useState<InventoryItem | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const fid = useId();
  const p = s.data;
  const i = p?.inventory;
  const all = i?.ok ? i.items : null;
  const types = useMemo(() => (all ? [...new Set(all.map((x) => x.type))].sort() : []), [all]);
  const rows = useMemo(() => {
    if (!all) return [];
    const needle = q.trim().toLowerCase();
    return sortItems(all.filter((x) => (!type || x.type === type) && (!needle || x.name.toLowerCase().includes(needle))), sort.key, sort.dir);
  }, [all, type, q, sort]);
  const shownCount = rows.reduce((n, r) => n + r.count, 0);
  const shownValue = rows.reduce((n, r) => n + (r.totalCents ?? 0), 0);
  const th = (k: SortKey, label: string, right = false) => (
    <th key={k} scope="col" className={right ? "text-right" : ""} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="inline-flex items-center gap-1 font-[inherit] uppercase tracking-[inherit] hover:text-silver" onClick={() => setSort((c) => ({ key: k, dir: c.key === k ? (c.dir === 1 ? -1 : 1) : k === "name" || k === "type" ? 1 : -1 }))}>
        {label}<span aria-hidden="true">{sort.key === k ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
      </button>
    </th>
  );
  return (
    <div>
      <Form s={s} cta="Look up inventory" />
      {selected && !s.imported && <ItemDetails item={selected} close={() => select(null)} refresh={openImportPanel} /> }
      {s.busy && <LookupPending label="Reading inventory…" />}
      {!s.imported && p && i && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          {!i.ok ? <ErrorState p={{ ...p, inventory: i }} /> : (
            <div className="rise">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Who p={p} />
                <p className="text-sm text-mute"><span className="mono text-silver">{i.itemCount.toLocaleString("en-US")}</span> items · <span className="mono text-silver">{i.pricedCount ? fmtUsd(i.totalUsdCents) : "No priced items"}</span> {i.truncated ? "partial estimate" : "estimated"}</p>
              </div>
              <SnapshotNote i={i} />
              <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
                <div><label className="label" htmlFor={`${fid}-q`}>Search items</label><input id={`${fid}-q`} type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name" maxLength={80} /></div>
                <div><label className="label" htmlFor={`${fid}-t`}>Type</label><select id={`${fid}-t`} className="select" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
              </div>
              <p className="mt-3 text-sm text-mute" role="status">Showing {rows.length.toLocaleString("en-US")} of {i.items.length.toLocaleString("en-US")} distinct items ({shownCount.toLocaleString("en-US")} in total, {fmtUsd(shownValue)} priced).</p>
              {rows.length === 0 ? <p className="mt-3 rounded-xl border border-dashed border-line-2 p-5 text-center text-sm text-mute">No items match this search.</p> : (
                <div className="table-wrap mt-3 max-h-[70vh] overflow-y-auto">
                  <table className="table">
                    <caption className="sr-only">CS2 inventory items with Skinport listing prices</caption>
                    <thead><tr>{th("name", "Item")}{th("type", "Type")}{th("count", "Count", true)}{th("price", "Price each", true)}{th("total", "Total", true)}</tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={`${r.marketHashName ?? r.name}|${r.status}`}>
                          <td className="min-w-[220px]">
                            <button type="button" aria-haspopup="dialog" onClick={() => select(r)} className="flex items-center gap-2.5 text-left text-blue-2 hover:underline">
                              <Icon icon={r.icon} size={36} />{r.name}
                            </button>
                          </td>
                          <td className="whitespace-nowrap text-mute">{r.type}</td>
                          <td className="mono text-right">{r.count.toLocaleString("en-US")}</td>
                          <td className="mono whitespace-nowrap text-right">{r.priceCents !== null ? fmtUsd(r.priceCents) : <span className="text-dim">{STATUS_TEXT[r.status]}</span>}</td>
                          <td className="mono whitespace-nowrap text-right">{r.totalCents !== null ? fmtUsd(r.totalCents) : <span className="text-dim">—</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Notes i={i} />
              <div className="mt-4"><Link href={`/cs2-inventory-value?q=${p.steamId}`} className="btn btn-ghost" rel="nofollow">Value summary</Link></div>
            </div>
          )}
        </div>
      )}
      <ImportPanel onResult={s.setImported} importer={s.importer} key={p?.steamId ?? "manual"} defaultSteamId={p?.steamId ?? null} open={!!i && !i.ok && i.state === "steam_error"} />
    </div>
  );
}
