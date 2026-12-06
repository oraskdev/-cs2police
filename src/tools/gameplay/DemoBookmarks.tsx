"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeOut, CopyButton } from "@/components/client-ui";
import {
  BOOKMARKS_KEY, CATEGORIES, DEFAULT_TICK_RATE, DEMO_COMMANDS_REF, EMPTY_FILE, MAX_BOOKMARKS, categoryLabel, clampTickRate, exportText, formatTime, gotoCommand,
  makeBookmark, parseImport, parseTickOrTime, serialize, sortBookmarks, tickToSeconds, type BookmarkFile, type CategoryId,
} from "./bookmarks.logic";
import { ConfirmButton, SectionTitle, downloadText, useCompleteOnce } from "./ui";

const SLUG = "cs2-demo-bookmarks";
const BADGE: Record<CategoryId, string> = { review: "badge-blue", clip: "badge-ok", report: "badge-warn" };

export default function DemoBookmarks() {
  const [file, setFile] = useState<BookmarkFile>(EMPTY_FILE);
  const [loaded, setLoaded] = useState(false);
  const [round, setRound] = useState("");
  const [when, setWhen] = useState("");
  const [player, setPlayer] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<CategoryId>("review");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [conv, setConv] = useState("");
  const importInput = useRef<HTMLInputElement>(null);
  const complete = useCompleteOnce(SLUG);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      if (raw) { const r = parseImport(raw); if (r.ok) setFile(r.file); }
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(BOOKMARKS_KEY, serialize(file)); } catch {}
  }, [file, loaded]);

  const rate = clampTickRate(file.tickRate);
  const sorted = useMemo(() => sortBookmarks(file.bookmarks), [file.bookmarks]);
  const preview = when.trim() ? parseTickOrTime(when, rate) : null;
  const convParsed = conv.trim() ? parseTickOrTime(conv, rate) : null;

  function add() {
    const p = parseTickOrTime(when, rate);
    if (!p.ok) { setError(p.error); return; }
    if (file.bookmarks.length >= MAX_BOOKMARKS) { setError(`This list is full (${MAX_BOOKMARKS} bookmarks). Export it and start a new one.`); return; }
    const r = round.trim() === "" ? null : Number(round);
    if (r !== null && (!Number.isInteger(r) || r < 1 || r > 99)) { setError("Round must be a whole number from 1 to 99, or empty."); return; }
    const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setFile((f) => ({ ...f, bookmarks: [...f.bookmarks, makeBookmark({ round: r, tick: p.tick, player, note, category }, id)] }));
    setError("");
    setStatus(`Bookmark added at tick ${p.tick}.`);
    setWhen(""); setNote("");
    complete();
  }
  async function onImport(f: File | undefined) {
    if (!f) return;
    try {
      const r = parseImport(await f.slice(0, 2 * 1024 * 1024).text());
      if (!r.ok) { setStatus(""); setError(`Import failed: ${r.error}`); return; }
      setFile(r.file);
      setError("");
      setStatus(`Imported ${r.file.bookmarks.length} bookmarks${r.skipped ? `, skipped ${r.skipped} invalid` : ""}.`);
    } catch { setError("Import failed: the file could not be read."); }
    if (importInput.current) importInput.current.value = "";
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <div className="min-w-0">
          <label className="label" htmlFor="bm-demo">Demo name</label>
          <input id="bm-demo" className="input" value={file.demoName} maxLength={120} onChange={(e) => setFile((f) => ({ ...f, demoName: e.target.value }))} placeholder="match730_003812345678901234567_1234567890_129.dem" autoComplete="off" spellCheck={false} />
        </div>
        <div>
          <label className="label" htmlFor="bm-rate">Tick rate</label>
          <input id="bm-rate" className="input mono" type="number" inputMode="numeric" min={1} max={1024} step={1} value={file.tickRate} onChange={(e) => setFile((f) => ({ ...f, tickRate: e.target.value === "" ? DEFAULT_TICK_RATE : Number(e.target.value) }))} />
          <p className="hint">CS2 demos use 64.</p>
        </div>
      </div>

      <SectionTitle>Add a bookmark</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="bm-when">Tick or time</label>
          <input id="bm-when" className="input mono" value={when} onChange={(e) => setWhen(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="12800 or 3:20" autoComplete="off" aria-describedby="bm-when-hint" />
          <p id="bm-when-hint" className="hint">{preview?.ok ? `= tick ${preview.tick} · ${formatTime(tickToSeconds(preview.tick, rate))} into the demo` : "Time is counted from the start of the demo, as in the demo UI."}</p>
        </div>
        <div>
          <label className="label" htmlFor="bm-round">Round (optional)</label>
          <input id="bm-round" className="input mono" type="number" inputMode="numeric" min={1} max={99} value={round} onChange={(e) => setRound(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="bm-player">Player (optional)</label>
          <input id="bm-player" className="input" value={player} maxLength={64} onChange={(e) => setPlayer(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="bm-cat">Category</label>
          <select id="bm-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="bm-note">Note</label>
        <textarea id="bm-note" className="textarea" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happens here, described factually" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={add}>Add bookmark</button>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <p className="text-sm text-mute" role="status" aria-live="polite">{status}</p>
      </div>

      <SectionTitle>Timeline ({sorted.length})</SectionTitle>
      {sorted.length === 0 ? <p className="text-sm text-dim">No bookmarks yet. They are saved in this browser only.</p> : (
        <ol className="grid gap-3">
          {sorted.map((b) => (
            <li key={b.id} className="rounded-xl border border-line bg-ink-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge ${BADGE[b.category]}`}>{categoryLabel(b.category)}</span>
                {b.round !== null && <span className="text-sm font-semibold text-silver">Round {b.round}</span>}
                <span className="mono text-sm text-mute">tick {b.tick} · {formatTime(tickToSeconds(b.tick, rate))}</span>
                {b.player && <span className="min-w-0 break-all text-sm text-mute">· {b.player}</span>}
              </div>
              {b.note && <p className="mt-2 break-words text-sm text-silver">{b.note}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="mono min-w-0 break-all rounded-lg bg-ink px-2 py-1.5 text-sm text-silver">{gotoCommand(b.tick)}</code>
                <CopyButton value={gotoCommand(b.tick)} label="Copy command" />
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Delete bookmark at tick ${b.tick}`} onClick={() => setFile((f) => ({ ...f, bookmarks: f.bookmarks.filter((x) => x.id !== b.id) }))}>Delete</button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <SectionTitle>Tick and time converter</SectionTitle>
      <label className="label" htmlFor="bm-conv">Tick or mm:ss</label>
      <input id="bm-conv" className="input mono" value={conv} onChange={(e) => setConv(e.target.value)} placeholder="96000 or 25:00" autoComplete="off" aria-describedby="bm-conv-out" />
      <p id="bm-conv-out" className={`mt-2 text-sm ${convParsed && !convParsed.ok ? "text-danger" : "text-mute"}`} aria-live="polite">
        {!convParsed ? `At ${rate} ticks per second, time = tick ÷ ${rate}.` : convParsed.ok ? `Tick ${convParsed.tick} = ${formatTime(tickToSeconds(convParsed.tick, rate))} (${tickToSeconds(convParsed.tick, rate).toFixed(2)} s) into the demo at ${rate} tick.` : convParsed.error}
      </p>

      <SectionTitle>Export and import</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" disabled={sorted.length === 0} onClick={() => downloadText(`${(file.demoName || "demo").replace(/[^\w.-]+/g, "_").slice(0, 60)}-bookmarks.json`, serialize(file))}>Download JSON</button>
        <input ref={importInput} id="bm-import" type="file" accept="application/json,.json" className="peer sr-only" onChange={(e) => void onImport(e.target.files?.[0])} />
        <label className="btn btn-ghost btn-sm peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-2" htmlFor="bm-import">Import JSON</label>
        <ConfirmButton label="Delete all bookmarks" confirmLabel="Click again to delete everything" onConfirm={() => { setFile((f) => ({ ...f, bookmarks: [] })); setStatus("All bookmarks deleted."); }} />
      </div>
      <p className="hint">Importing replaces the current list. Stored only in this browser’s localStorage ({BOOKMARKS_KEY}); nothing is sent to a server.</p>
      {sorted.length > 0 && <div className="mt-4"><CodeOut label="Plain text for a report or notes" value={exportText(file)} /></div>}
      <p className="hint">The text lists only what you wrote. If you include it in a report, describe what can be seen at each tick and let the reviewer judge; a bookmark is not proof of anything by itself.</p>

      <SectionTitle>Demo playback commands</SectionTitle>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">CS2 console commands for demo playback</caption>
          <thead><tr><th scope="col">Command</th><th scope="col">What it does</th></tr></thead>
          <tbody>{DEMO_COMMANDS_REF.map((c) => <tr key={c.command}><td className="mono whitespace-nowrap text-silver">{c.command}</td><td className="text-mute">{c.does}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
