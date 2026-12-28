"use client";

import { DemoWalkthrough } from "@/components/DemoWalkthrough";
import { DemoDownloadGuide } from "@/components/DemoDownloadGuide";
import Link from "next/link";
import { track } from "@/components/client-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAP_LABEL } from "@/lib/match-review";

type Demo = { id: string; status: string; progress: number; error: string | null; fileName: string; sizeBytes: number; map: string | null; rounds: number | null; scoreOwn: number | null; scoreOpp: number | null; ownFound: boolean; createdAt: string };
type Limits = { enabled: boolean; reason: string | null; maxBytes: number; dailyCap: number; usedToday: number; pending: number };

export const STATUS_LABEL: Record<string, string> = { queued: "Waiting in queue", parsing: "Analysing", done: "Ready", failed: "Failed" };
const mb = (b: number) => `${(b / 1_000_000).toFixed(b < 10_000_000 ? 1 : 0)} MB`;
export const mapName = (m: string | null) => (m ? MAP_LABEL[m.replace(/^(de|cs)_/, "") as keyof typeof MAP_LABEL] ?? m : "Unknown map");

/** Same magic-byte rule as the server (src/lib/demo/validate.ts); here only to give instant feedback. */
async function looksLikeDemo(f: File): Promise<string | null> {
  const b = new Uint8Array(await f.slice(0, 8).arrayBuffer());
  const s = String.fromCharCode(...b);
  if (s === "PBDEMS2\0" || (b[0] === 0x1f && b[1] === 0x8b) || s.startsWith("BZh")) return null;
  if (s === "HL2DEMO\0") return "This is a CS:GO demo. Only CS2 demos can be analysed.";
  return "This is not a CS2 demo file. Pick the .dem file (or a .dem.gz / .dem.bz2 of it).";
}

export function DemoUploads() {
  const [demos, setDemos] = useState<Demo[] | null>(null);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/me/demos", { cache: "no-store" });
      const j = (await r.json()) as { demos: Demo[]; limits: Limits; error?: string };
      if (!r.ok) throw new Error(j.error ?? "Could not load your demos.");
      setDemos(j.demos); setLimits(j.limits);
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const busy = demos?.some((d) => d.status === "queued" || d.status === "parsing");
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [busy, load]);

  async function upload(f: File) {
    setErr(null);
    if (!limits) return;
    if (f.size > limits.maxBytes) { setErr(`The file is ${mb(f.size)}; the limit is ${mb(limits.maxBytes)}.`); return; }
    const bad = await looksLikeDemo(f);
    if (bad) { setErr(bad); return; }
    setPct(0);
    // XMLHttpRequest because fetch() cannot report upload progress. The body is the raw file (streamed by the browser).
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/me/demos/upload");
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(f.name));
    xhr.setRequestHeader("x-file-modified", String(f.lastModified));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setPct(Math.round((100 * e.loaded) / e.total)); };
    xhr.onload = () => {
      setPct(null);
      if (fileRef.current) fileRef.current.value = "";
      let msg: string | null = null;
      try { msg = (JSON.parse(xhr.responseText) as { error?: string }).error ?? null; } catch { /* not JSON */ }
      if (xhr.status >= 400) setErr(msg ?? `Upload failed (${xhr.status}).`);
      if (xhr.status >= 200 && xhr.status < 300) track("demo_upload_accepted","cs2-cheat-checker");
      void load();
    };
    xhr.onerror = () => { setPct(null); setErr("The upload was interrupted. Check your connection and try again."); };
    xhr.send(f);
  }

  async function remove(id: string) {
    if (!confirm("Delete this analysis? This cannot be undone.")) return;
    const r = await fetch(`/api/me/demos/${id}`, { method: "DELETE" });
    if (!r.ok) setErr("Could not delete it. Please try again.");
    await load();
  }
  async function removeAll() {
    if (!confirm("Delete ALL your demo analyses? This cannot be undone.")) return;
    await fetch("/api/me/demos", { method: "DELETE" });
    await load();
  }

  return (
    <div className="mt-6 space-y-6">
      <section aria-labelledby="dm-up" className="panel p-5">
        <h2 id="dm-up" className="text-lg font-bold">Upload a demo</h2>
        <p className="hint">
          Choose a replay from your own match.
          .dem, .dem.gz and .dem.bz2 work{limits ? `, up to ${mb(limits.maxBytes)}` : ""}.
        </p>
        <p className="hint">The report shortcut is available for 24 hours after analysis. Check the player and review the replay before reporting.</p>
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-blue-2 underline">Where do I find my demo? Show download steps</summary>
          <DemoDownloadGuide />
        </details>
        {limits && !limits.enabled && <p className="mt-3 rounded-lg border border-line p-3 text-sm text-mute">{limits.reason}</p>}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="dm-file" className="sr-only">Demo file</label>
          <input id="dm-file" ref={fileRef} type="file" accept=".dem,.gz,.bz2,application/octet-stream" className="input max-w-full text-sm" disabled={!limits?.enabled || pct !== null} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          {limits && <span className="badge">{limits.usedToday}/{limits.dailyCap} in 24 h</span>}
        </div>
        {pct !== null && (
          <div className="mt-3" role="status" aria-live="polite">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B111B]"><div className="h-full bg-[#428DFF] transition-all" style={{ width: `${pct}%` }} /></div>
            <p className="hint">Uploading… {pct}%</p>
          </div>
        )}
        {err && <p role="alert" className="mt-3 text-sm text-danger">{err}</p>}
        <DemoWalkthrough compact />
        <details className="mt-4 text-sm text-mute">
          <summary className="cursor-pointer font-semibold text-silver">What happens to my file?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>The file is saved to the server&apos;s temporary disk, analysed in a separate, time- and memory-limited process, and deleted as soon as the analysis finishes (or fails). Leftovers are removed by an hourly cleanup.</li>
            <li>Your private results show player names and statistics. For players above 50%, encrypted Steam IDs support report preparation for 24 hours, then expire and are removed at hourly cleanup. Deleting the analysis removes them immediately.</li>
            <li>You can delete any analysis at any time, and it is removed with your account. It is included in your data export.</li>
            <li>Free AI review highlights unusual kills for replay. You get private evidence to check, never an automatic verdict or report.</li>
          </ul>
        </details>
      </section>

      <section aria-labelledby="dm-list" className="panel p-5">
        <h2 id="dm-list" className="text-lg font-bold">Your analyses</h2>
        {!demos ? <p className="mt-3 text-sm text-mute">Loading…</p> : demos.length === 0 ? <p className="mt-3 text-sm text-mute">No demos yet.</p> : (
          <ul className="mt-4 space-y-3">
            {demos.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-silver">{d.status === "done" ? `${mapName(d.map)} · ${d.rounds} rounds${d.scoreOwn != null ? ` · ${d.scoreOwn}:${d.scoreOpp}` : ""}` : d.fileName}</p>
                  <p className="text-xs text-dim">{new Date(d.createdAt).toLocaleString()} · {mb(d.sizeBytes)} · <span className={d.status === "failed" ? "text-danger" : ""}>{STATUS_LABEL[d.status] ?? d.status}</span>{d.status === "done" && !d.ownFound ? " · you are not in this demo" : ""}</p>
                  {(d.status === "queued" || d.status === "parsing") && <div className="mt-2 h-1.5 w-48 max-w-full overflow-hidden rounded-full bg-[#0B111B]" role="progressbar" aria-valuenow={d.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Analysis progress"><div className="h-full bg-[#428DFF]" style={{ width: `${d.progress}%` }} /></div>}
                  {d.error && <p className="mt-1 text-sm text-mute">{d.error}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  {d.status === "done" && <Link href={`/match-review/demos/${d.id}`} className="btn btn-primary btn-sm">Open</Link>}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(d.id)} aria-label={`Delete analysis of ${d.fileName}`}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {demos && demos.length > 0 && <button type="button" className="btn btn-danger btn-sm mt-4" onClick={() => void removeAll()}>Delete all analyses</button>}
      </section>
    </div>
  );
}
