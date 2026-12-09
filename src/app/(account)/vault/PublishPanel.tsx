"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DESCRIPTION_MAX, LIBRARY_TYPES, STATUS_LABEL, TITLE_MAX, TYPE_LABEL, type LibraryStatus, type LibraryType } from "@/lib/config-library/constants";

type Finding = { code: string; severity: "block" | "review" | "info"; message: string };
type Entry = { slug: string; title: string; status: LibraryStatus; sourceConfigId: string | null; moderationReason: string | null; typeLabel: string };

/** Voluntary publishing of one vault config to the public library. The vault entry itself never changes. */
export function PublishPanel({ configId, name, text }: { configId: string; name: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(name);
  const [description, setDescription] = useState("");
  const [type, setType] = useState<LibraryType>(() => guess(text));
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "ok" | "warn" | "err"; text: string; slug?: string | null; findings?: Finding[] } | null>(null);
  const [mine, setMine] = useState<Entry[] | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/configs");
    if (r.ok) setMine(((await r.json()) as { configs: Entry[] }).configs);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const fromThis = (mine ?? []).filter((m) => m.sourceConfigId === configId);

  async function publish() {
    setBusy(true); setResult(null);
    const r = await fetch("/api/configs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ configId, title, description, type, anonymous }) });
    const j = (await r.json().catch(() => ({}))) as { status?: string; slug?: string; error?: string; findings?: Finding[]; original?: { slug: string | null } };
    setBusy(false);
    if (r.status === 201) {
      setResult(j.status === "approved"
        ? { tone: "ok", text: "Published in the community library.", slug: j.slug, findings: j.findings }
        : { tone: "warn", text: "Sent for review. A moderator checks it before it appears in the library.", slug: j.slug, findings: j.findings });
      setOpen(false); await load();
    } else if (r.status === 409 && j.original) setResult({ tone: "warn", text: j.error ?? "Already in the library.", slug: j.original.slug });
    else setResult({ tone: "err", text: j.error ?? "Could not publish.", findings: j.findings });
  }

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-silver">Community library</h2>
        <Link className="text-sm text-blue-2 underline" href="/configs">Browse the library</Link>
      </div>
      {fromThis.length > 0 && (
        <ul className="mt-2 grid gap-1 text-sm">
          {fromThis.map((m) => (
            <li key={m.slug} className="flex flex-wrap gap-2"><Link className="text-blue-2 underline" href={`/configs/${m.slug}`}>{m.title}</Link><span className="text-mute">{STATUS_LABEL[m.status]}{m.moderationReason ? ` · ${m.moderationReason}` : ""}</span></li>
          ))}
        </ul>
      )}
      {!open ? (
        <div className="mt-2">
          <p className="text-sm text-mute">Share this config with other players. A snapshot of the current version is published; editing or unpublishing later never changes your vault copy. Configs that need sv_cheats, use multi-action or null-bind scripts, or contain links are refused.</p>
          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setOpen(true)}>Publish to library…</button>
        </div>
      ) : (
        <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); void publish(); }}>
          <label className="grid gap-1 text-sm text-mute">Title<input className="input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} required /></label>
          <label className="grid gap-1 text-sm text-mute">Type
            <select className="select" value={type} onChange={(e) => setType(e.target.value as LibraryType)}>{LIBRARY_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select>
          </label>
          <label className="grid gap-1 text-sm text-mute">Description (what it is for, who it suits; 80+ characters helps it appear in search)
            <textarea className="input min-h-24" value={description} maxLength={DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <p className="text-xs text-mute">{description.trim().length} / {DESCRIPTION_MAX} · no links or HTML</p>
          <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> Publish anonymously (hide my Steam name)</label>
          <div className="flex flex-wrap gap-2"><button className="btn btn-primary btn-sm" disabled={busy}>Publish</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
      {result && (
        <div role={result.tone === "err" ? "alert" : "status"} className={`mt-3 rounded-lg border p-3 text-sm ${result.tone === "ok" ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : result.tone === "warn" ? "border-amber-400/30 bg-amber-500/10 text-amber-100" : "border-red-400/40 bg-red-500/10 text-red-200"}`}>
          <p>{result.text} {result.slug && <Link className="underline" href={`/configs/${result.slug}`}>Open it</Link>}</p>
          {result.findings && result.findings.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{result.findings.map((f) => <li key={f.code}>{f.message}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}

/** Lightweight pre-selection only; the creator picks the real type. */
function guess(text: string): LibraryType {
  const t = text.toLowerCase();
  if (/(^|\s)-(novid|console|fullscreen|freq|refresh)\b/.test(t)) return "launch";
  if ((t.match(/\bbuy\b/g) ?? []).length >= 2) return "buybinds";
  if ((t.match(/cl_crosshair/g) ?? []).length >= 3 || /\bcs[a-z0-9]{44}\b/i.test(t)) return "crosshair";
  if ((t.match(/viewmodel_/g) ?? []).length >= 2) return "viewmodel";
  if ((t.match(/cl_radar|cl_hud_radar/g) ?? []).length >= 2) return "radar";
  if ((t.match(/\bsnd_|\bvolume\b/g) ?? []).length >= 2) return "audio";
  if ((t.match(/^\s*bind\b/gm) ?? []).length >= 3) return "binds";
  if (/\bsensitivity\b/.test(t) && t.split("\n").filter((l) => l.trim()).length <= 4) return "sensitivity";
  return "autoexec";
}
