"use client";
import { useCallback, useEffect, useState } from "react";
import { SteamSignIn, useMe } from "@/components/HeaderClient";
import { track } from "@/components/client-ui";

type Item = { id: string; steamId: string; name: string | null; notify: boolean; source: string; bans: null | { vac: number; game: number; community: boolean; economy: string }; lastCheckedAt: string | null; expiresAt: string | null; createdAt: string };
type Change = { steamId: string; observedAt: string; changes: Record<string, { from: unknown; to: unknown }> };
const LABEL: Record<string, string> = { vac: "VAC bans", game: "Game bans", community: "Community ban", economy: "Economy ban" };

export default function BanTracker() {
  return <div className="min-h-48 sm:min-h-24 lg:min-h-16"><BanTrackerContent /></div>;
}

function BanTrackerContent() {
  const me = useMe();
  const [items, setItems] = useState<Item[] | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "err" | "ok"; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/watchlist");
    if (r.ok) { const j = await r.json(); setItems(j.items); setChanges(j.changes); }
  }, []);
  useEffect(() => { if (me?.user) void load(); }, [me, load]);

  if (!me) return <p className="text-mute" role="status">Loading…</p>;
  if (!me.user) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <p className="min-w-0 flex-1 text-[#cdd8ea]">Watchlists are private, so you need to sign in with Steam to use the tracker. We receive only your public SteamID — never your password or Steam Guard codes.</p>
        <SteamSignIn className="btn btn-primary" />
      </div>
    );
  }

  async function add() {
    if (!input.trim() || busy) return;
    setBusy(true); setMsg(null);
    const r = await fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: input.trim() }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "err", text: j.error ?? "Could not add that account." });
    setInput(""); setMsg({ tone: "ok", text: `Now watching ${j.name ?? j.steamId}.` }); track("tool_complete", "cs2-ban-tracker"); void load();
  }
  async function remove(id: string) { await fetch(`/api/watchlist/${id}`, { method: "DELETE" }); void load(); }
  async function toggle(it: Item) { await fetch(`/api/watchlist/${it.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notify: !it.notify }) }); void load(); }

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <label htmlFor="bt-in" className="label">Steam profile URL or SteamID64 to watch</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="bt-in" className="input mono flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://steamcommunity.com/profiles/7656119…" autoComplete="off" spellCheck={false} maxLength={200} />
          <button className="btn btn-primary" disabled={busy || !input.trim()}>{busy ? "Adding…" : "Watch account"}</button>
        </div>
        {msg && <p className={`mt-2 text-sm ${msg.tone === "err" ? "text-danger" : "text-ok"}`} role={msg.tone === "err" ? "alert" : "status"}>{msg.text}</p>}
      </form>

      <div className="mt-6" aria-live="polite">
        {items === null ? <p className="text-mute">Loading your watchlist…</p> : items.length === 0 ? <p className="rounded-xl border border-dashed border-line-2 p-4 text-mute">Your watchlist is empty. Add an account above to start tracking changes to its public ban record.</p> : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Your private watchlist</caption>
              <thead><tr><th scope="col">Account</th><th scope="col">VAC</th><th scope="col">Game</th><th scope="col">Last checked</th><th scope="col">Notify</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td><a className="font-semibold text-silver hover:text-blue-2" href={`/lookup/${it.steamId}`} rel="nofollow">{it.name ?? "Unknown"}</a><div className="mono text-xs text-dim">{it.steamId}{it.source === "enhanced" ? " · Enhanced monitoring" : ""}</div></td>
                    <td className="mono">{it.bans ? it.bans.vac : "—"}</td>
                    <td className="mono">{it.bans ? it.bans.game : "—"}</td>
                    <td className="whitespace-nowrap text-mute">{it.lastCheckedAt ? new Date(it.lastCheckedAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "Pending"}</td>
                    <td><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={it.notify} onChange={() => void toggle(it)} /><span className="sr-only">Notify me about changes for {it.name ?? it.steamId}</span></label></td>
                    <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(it.id)}>Remove<span className="sr-only"> {it.name ?? it.steamId}</span></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {changes.length > 0 && (
          <div className="mt-6">
            <h3 className="display text-lg font-semibold">Observed changes</h3>
            <ul className="mt-2 space-y-2">
              {changes.map((c, i) => (
                <li key={i} className="rounded-xl border border-line p-3 text-sm">
                  <span className="mono text-dim">{new Date(c.observedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span> — <span className="mono">{c.steamId}</span>: {Object.entries(c.changes).map(([k, v]) => `${LABEL[k] ?? k} ${String(v.from)} → ${String(v.to)}`).join("; ")}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-dim">A change in the public record does not show why, or in which game, a ban was issued, and does not mean any report caused it.</p>
          </div>
        )}
      </div>
    </div>
  );
}
