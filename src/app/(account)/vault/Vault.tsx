"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { PublishPanel } from "./PublishPanel";

type ListItem = { id: string; tool: string; name: string; version: number; shared: boolean; updatedAt: string };
type Full = { id: string; tool: string; name: string; version: number; text: string; textual: boolean; shared: boolean; shareId: string | null; updatedAt: string; versions: { version: number; name: string; createdAt: string }[] };
type Compat = { build: string; checkedAgainst: number; verified: { name: string; slug: string }[]; cheats: { name: string; slug: string }[]; server: { name: string; slug: string }[]; unknown: string[]; binds: number; aliases: number; skipped: number };
type Diff = { a: number; b: number; rows: { kind: string; key: string; a: string | null; b: string | null; status: string }[]; counts: Record<string, number> };

const MAX = 8 * 1024;
const fmtD = (s: string) => new Date(s).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error ?? `Request failed (${res.status})`);
  return j as T;
}

export function Vault() {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [sel, setSel] = useState<Full | null>(null);
  const [compat, setCompat] = useState<Compat | null>(null);
  const [draft, setDraft] = useState("");
  const [draftName, setDraftName] = useState("");
  const [diff, setDiff] = useState<Diff | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nName, setNName] = useState("");
  const [nText, setNText] = useState("");

  const loadList = useCallback(async () => {
    try { setList((await api<{ configs: ListItem[] }>("/api/saved-configs")).configs); } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);

  async function open(id: string) {
    setErr(null); setMsg(null); setDiff(null);
    try {
      const r = await api<{ config: Full; compat: Compat | null }>(`/api/saved-configs/${id}`);
      setSel(r.config); setCompat(r.compat); setDraft(r.config.text); setDraftName(r.config.name);
    } catch (e) { setErr((e as Error).message); }
  }
  async function run<T>(fn: () => Promise<T>, ok?: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { const r = await fn(); if (ok) setMsg(ok); return r; } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const r = await run(() => api<{ config: { id: string } }>("/api/saved-configs/import", { method: "POST", body: JSON.stringify({ name: nName, text: nText }) }), "Saved to your vault.");
    if (r) { setNName(""); setNText(""); await loadList(); await open(r.config.id); }
  }
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    if (f.size > MAX) { setErr("That file is larger than 8 KB."); return; }
    setNText(await f.text()); if (!nName) setNName(f.name.replace(/\.(cfg|vcfg|txt)$/i, "").slice(0, 60));
  }
  async function save() {
    if (!sel) return;
    const patch: { name?: string; text?: string } = {};
    if (draftName !== sel.name) patch.name = draftName;
    if (sel.textual && draft !== sel.text) patch.text = draft;
    if (!Object.keys(patch).length) { setMsg("No changes to save."); return; }
    const r = await run(() => api(`/api/saved-configs/${sel.id}`, { method: "PATCH", body: JSON.stringify(patch) }), "Saved as a new version.");
    if (r) { await open(sel.id); await loadList(); }
  }
  async function action(body: Record<string, unknown>, ok: string) {
    if (!sel) return;
    const r = await run(() => api<{ config: Full }>(`/api/saved-configs/${sel.id}/action`, { method: "POST", body: JSON.stringify(body) }), ok);
    if (r) { await loadList(); await open(r.config.id); }
  }
  async function compare(a: number, b: number) {
    if (!sel) return;
    const r = await run(() => api<{ diff: Diff }>(`/api/saved-configs/${sel.id}?a=${a}&b=${b}`));
    if (r) setDiff(r.diff);
  }
  async function remove() {
    if (!sel || !confirm(`Delete “${sel.name}” and all its versions?`)) return;
    const r = await run(() => api(`/api/saved-configs/${sel.id}`, { method: "DELETE" }), "Deleted.");
    if (r) { setSel(null); setCompat(null); await loadList(); }
  }
  const shareUrl = sel?.shareId ? `${typeof location !== "undefined" ? location.origin : ""}/c/${sel.shareId}` : null;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
      <aside className="grid content-start gap-4">
        <form onSubmit={create} className="card grid gap-2 p-4">
          <h2 className="font-semibold text-silver">Add a config</h2>
          <label className="text-sm text-mute" htmlFor="vn">Name</label>
          <input id="vn" className="input" value={nName} maxLength={60} onChange={(e) => setNName(e.target.value)} required placeholder="autoexec" />
          <label className="text-sm text-mute" htmlFor="vt">Paste config text</label>
          <textarea id="vt" className="input mono min-h-28 text-xs" value={nText} onChange={(e) => setNText(e.target.value)} required placeholder={"sensitivity 1.2\ncl_crosshairsize 2"} />
          <label className="text-sm text-mute">…or import a file <input type="file" accept=".cfg,.vcfg,.txt,text/plain" onChange={onFile} className="mt-1 block text-xs" /></label>
          <p className="text-xs text-mute">{new Blob([nText]).size} / {MAX} bytes · stored as text, never executed</p>
          <button className="btn btn-primary" disabled={busy}>Save to vault</button>
        </form>
        <div className="card p-4">
          <h2 className="font-semibold text-silver">Your configs</h2>
          {list === null ? <p className="mt-2 text-sm text-mute">Loading…</p> : list.length === 0 ? <p className="mt-2 text-sm text-mute">Nothing saved yet.</p> : (
            <ul className="mt-2 grid gap-1">
              {list.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => open(c.id)} className={`w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5 ${sel?.id === c.id ? "bg-white/10" : ""}`}>
                    <span className="block truncate font-medium text-silver">{c.name}</span>
                    <span className="text-xs text-mute">v{c.version} · {c.tool === "config-vault" ? "cfg" : c.tool}{c.shared ? " · shared" : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className="grid content-start gap-4">
        {err && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
        {msg && <p role="status" className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{msg}</p>}
        {!sel ? <div className="card p-6 text-mute">Pick a config on the left, or add one. Tool presets you saved while signed in show up here too.</div> : (
          <>
            <div className="card grid gap-3 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid flex-1 gap-1 text-sm text-mute">Name<input className="input" value={draftName} maxLength={60} onChange={(e) => setDraftName(e.target.value)} /></label>
                <span className="text-sm text-mute">Version {sel.version} · updated {fmtD(sel.updatedAt)}</span>
              </div>
              {sel.textual
                ? <textarea aria-label="Config text" className="input mono min-h-72 text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} />
                : <><pre className="mono max-h-72 overflow-auto rounded-lg bg-black/30 p-3 text-xs">{sel.text}</pre><p className="text-xs text-mute">Saved by the <Link className="underline" href={`/${sel.tool}`}>{sel.tool}</Link> tool. Open the tool to change it; you can still rename, duplicate or export it here.</p></>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Save new version</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(sel.textual ? draft : sel.text); setMsg("Copied."); }}>Copy</button>
                <a className="btn btn-ghost btn-sm" href={`/api/saved-configs/${sel.id}?download=1`} download rel="nofollow">Export</a>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => action({ action: "duplicate" }, "Duplicated.")}>Duplicate</button>
                {sel.textual && (sel.shared
                  ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => action({ action: "unshare" }, "Share link turned off.")}>Stop sharing</button>
                  : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Anyone with the link will be able to read this config's name and text. Your Steam profile is not shown. Continue?")) void action({ action: "share" }, "Share link created."); }}>Share…</button>)}
                <button type="button" className="btn btn-ghost btn-sm text-red-300" disabled={busy} onClick={remove}>Delete</button>
              </div>
              {shareUrl && <p className="text-sm text-mute">Public read-only link (not indexed by search engines): <a className="mono break-all text-blue-2 underline" href={shareUrl}>{shareUrl}</a></p>}
            </div>

            {sel.textual && <PublishPanel key={sel.id} configId={sel.id} name={sel.name} text={sel.text} />}

            {compat && (
              <div className="card p-4">
                <h2 className="font-semibold text-silver">Compatibility review</h2>
                <p className="mt-1 text-sm text-mute">Checked against {compat.checkedAgainst} commands verified on CS2 build {compat.build}. {compat.verified.length} recognised · {compat.binds} binds · {compat.aliases} aliases{compat.skipped ? ` · ${compat.skipped} lines not understood` : ""}.</p>
                {compat.cheats.length > 0 && <p className="mt-2 text-sm text-amber-200">Needs sv_cheats 1, so ignored on official servers: {compat.cheats.map((c, i) => <span key={c.name}>{i ? ", " : ""}<Link className="mono underline" href={`/commands/${c.slug}`}>{c.name}</Link></span>)}</p>}
                {compat.server.length > 0 && <p className="mt-2 text-sm text-amber-200">Server-side only (no effect unless you host): {compat.server.map((c, i) => <span key={c.name}>{i ? ", " : ""}<Link className="mono underline" href={`/commands/${c.slug}`}>{c.name}</Link></span>)}</p>}
                {compat.unknown.length > 0 && <p className="mt-2 text-sm text-mute">Not in our verified reference (may still be valid, or removed since CS:GO): <span className="mono">{compat.unknown.slice(0, 40).join(", ")}{compat.unknown.length > 40 ? ` +${compat.unknown.length - 40} more` : ""}</span></p>}
                {!compat.cheats.length && !compat.server.length && !compat.unknown.length && <p className="mt-2 text-sm text-emerald-200">No problems found against the reference.</p>}
              </div>
            )}

            <div className="card p-4">
              <h2 className="font-semibold text-silver">Version history</h2>
              <p className="mt-1 text-sm text-mute">The newest 20 earlier versions are kept. Restoring saves a new version, so it can be undone.</p>
              <ul className="mt-2 grid gap-1 text-sm">
                <li className="flex flex-wrap items-center gap-2"><span className="font-medium text-silver">v{sel.version}</span><span className="text-mute">current</span></li>
                {sel.versions.map((v) => (
                  <li key={v.version} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-silver">v{v.version}</span><span className="text-mute">{v.name} · {fmtD(v.createdAt)}</span>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => compare(v.version, sel.version)}>Compare with current</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => action({ action: "restore", version: v.version }, `Restored v${v.version} as a new version.`)}>Restore</button>
                  </li>
                ))}
              </ul>
              {diff && (
                <div className="mt-3 overflow-x-auto">
                  <p className="text-sm text-mute">v{diff.a} → v{diff.b}: {diff.counts.added} added · {diff.counts.removed} removed · {diff.counts.changed} changed</p>
                  <table className="mt-2 w-full text-xs"><thead><tr className="text-left text-mute"><th className="p-1">Setting</th><th className="p-1">v{diff.a}</th><th className="p-1">v{diff.b}</th></tr></thead>
                    <tbody>{diff.rows.filter((r) => r.status !== "same").map((r) => (
                      <tr key={r.kind + r.key} className={r.status === "added" ? "text-emerald-200" : r.status === "removed" ? "text-red-200" : "text-amber-100"}><td className="mono p-1">{r.kind === "cvar" ? r.key : `${r.kind} ${r.key}`}</td><td className="mono p-1">{r.a ?? "—"}</td><td className="mono p-1">{r.b ?? "—"}</td></tr>
                    ))}</tbody></table>
                  {diff.rows.every((r) => r.status === "same") && <p className="text-sm text-mute">No setting differences (comments or formatting only).</p>}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
