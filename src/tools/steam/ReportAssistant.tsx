"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ProfileResult } from "@/lib/steam/api";
import { track } from "@/components/client-ui";
import { useMe } from "@/components/HeaderClient";
import { buildReportText, steamAppUrl, steamProfileUrl, CHAT_BIND_KEYS, chatBindCommand, chatLine, chatSayCommand, steamReportUrl, type ChatBindKey } from "./reportText";
import { Notice } from "@/components/ui";
import { ProfileCard } from "./ProfileCard";
import { SubmitSteps } from "./SubmitSteps";
import { doLookup } from "./SteamLookup";

export const REASONS: [string, string, string][] = [
  ["aim_hacking", "Aim hacking", "Aim that locks or snaps in a way that looks software-assisted."],
  ["wall_hacking", "Wall hacking", "Consistently tracking or pre-aiming players through solid cover."],
  ["other_hacking", "Other hacking", "Other suspected cheat software, e.g. speed or movement scripts."],
  ["griefing", "Griefing", "Deliberately sabotaging their own team."],
  ["abusive_comms", "Abusive communications or profile", "Abusive voice, text, name or avatar."],
];

type Done = { steamId: string; name: string | null; reason: string; text: string; caseId: string | null; copied: boolean; opened: boolean };

export default function ReportAssistant() {
  const me = useMe();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [reason, setReason] = useState("");
  const [ctx, setCtx] = useState("");
  const [evidence, setEvidence] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [recopied, setRecopied] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  // Only the newest lookup may update the screen: a slow earlier answer must never overwrite a newer search.
  const seq = useRef(0);
  async function find(v: string) {
    if (!v.trim()) return;
    const mine = ++seq.current;
    setBusy(true); setError(null); setProfile(null); setDone(null);
    const r = await doLookup(v.trim(), true);
    if (mine !== seq.current) return;
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setProfile(r.data.profile);
    track("report_profile_found", "report-cs2-player");
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const id = q.get("id") ?? q.get("q");
    const r = q.get("reason");
    if (r && REASONS.some((x) => x[0] === r)) setReason(r);
    // Text typed before the page finished loading its script wins over the URL (the DOM already holds it).
    // Never rewrite the field while the person is in it: setting the value moves the caret and their typing
    // would be appended to the prefilled ID. They will press Find player themselves.
    const el = inputRef.current;
    const typed = el?.value.trim() ?? "";
    if (el && document.activeElement === el) { if (typed) setInput(el.value); return; }
    const start = typed || id;
    if (start) { setInput(start); void find(start); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * One press: copy the report text, open the player's official Steam profile, save the private case.
   * The copy and the new tab happen first, inside the click itself, so browsers do not block them.
   * Nothing is sent to Steam by us: the user presses Submit in Steam.
   */
  async function report(chosen: string = reason) {
    if (!profile?.summary || !chosen || busy || !me?.user) return;
    const reason = chosen;
    setReason(chosen);
    setError(null);
    const steamId = profile.steamId, name = profile.summary.personaName;
    const text = buildReportText({ steamId, name, reason, matchContext: ctx, evidence });
    let copied = false;
    const copy = navigator.clipboard?.writeText(text).then(() => { copied = true; }).catch(() => {});
    const opened = !!window.open(steamReportUrl(steamId, reason, text), "_blank", "noopener");
    setBusy(true);
    let caseId: string | null = null;
    try {
      const res = await fetch("/api/cases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetSteamId: steamId, reason, matchContext: ctx || undefined, evidence: evidence || undefined }) });
      const j = await res.json();
      if (res.ok) caseId = j.case.publicId; else setError(j.error ?? "The case could not be saved, but your report text is ready below.");
    } catch { setError("Network error: the case was not saved, but your report text is ready below."); }
    await copy;
    setBusy(false);
    setDone({ steamId, name, reason, text, caseId, copied, opened });
    track("report_handoff", "report-cs2-player", { saved: !!caseId, copied, opened });
  }

  async function recopy() {
    if (!done) return;
    try { await navigator.clipboard.writeText(done.text); setRecopied(true); setTimeout(() => setRecopied(false), 2000); } catch {}
  }

  const reasonLabel = (r: string) => REASONS.find((x) => x[0] === r)?.[1] ?? r;
  return (
    <div>
      <form action="/report-cs2-player" method="get" onSubmit={(e) => { e.preventDefault(); void find(input); }} noValidate>
        <label htmlFor="ra-in" className="label">Steam profile link or SteamID64 of the player</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input ref={inputRef} id="ra-in" name="id" className="input mono flex-1" value={input} onChange={(e) => setInput(e.target.value)} onPaste={(e) => { const v = e.clipboardData.getData("text").trim(); if (/steamcommunity\.com\/|^7656119\d{10}$/.test(v)) { e.preventDefault(); setInput(v); void find(v); } }} placeholder="https://steamcommunity.com/profiles/7656119…" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} aria-describedby="ra-msg" aria-invalid={!!error && !profile} />
          <button className="btn btn-primary" type="submit" disabled={busy && !profile}>{busy && !profile ? "Finding…" : "Find player"}</button>
        </div>
        <p id="ra-msg" className={`mt-2 text-sm ${error ? "text-danger" : "text-dim"}`} role={error ? "alert" : undefined}>{error ?? "Only steamcommunity.com links are accepted."}</p>
      </form>

      {profile && !done && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          <ProfileCard p={profile} showActions={false} />
          {profile.summary && (
            <div className="mt-6 space-y-5">
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-sm font-semibold text-blue-2">Add match details first <span className="font-normal text-dim">(optional, makes the report more useful)</span></summary>
                <div className="mt-4 space-y-4">
                  <div>
                    <label htmlFor="ra-ctx" className="label">Match</label>
                    <input id="ra-ctx" className="input" value={ctx} onChange={(e) => setCtx(e.target.value)} maxLength={600} placeholder="e.g. Premier, Mirage, 5 Dec 2026 ~21:30 CET, rounds 4, 9 and 13" />
                  </div>
                  <div>
                    <label htmlFor="ra-ev" className="label">What you saw</label>
                    <textarea id="ra-ev" className="textarea" rows={3} value={evidence} onChange={(e) => setEvidence(e.target.value)} maxLength={4000} placeholder="Behaviour, demo round and tick numbers, clip names. No insults or personal details." />
                    <p className="hint">Private to you, stored encrypted, removed automatically after the retention period.</p>
                  </div>
                </div>
              </details>
              <div>
                <p className="label">{me?.user ? "One click: pick what you saw" : "Pick what you saw"}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {REASONS.map(([v, l, d]) => {
                    const cls = `flex min-h-11 w-full items-start gap-3 rounded-xl border p-3 text-left ${reason === v ? "border-blue bg-[rgba(66,141,255,.1)]" : "border-line hover:border-blue"}`;
                    const body = <span><span className="block font-semibold text-silver">{l} <span aria-hidden="true" className="text-blue-2">→</span></span><span className="block text-sm text-mute">{d}</span></span>;
                    return me?.user
                      ? <button key={v} type="button" className={cls} disabled={busy} onClick={() => void report(v)}>{body}</button>
                      : <a key={v} className={cls} rel="nofollow" href={`/api/auth/steam/login?next=${encodeURIComponent(`/report-cs2-player?id=${profile.steamId}&reason=${v}`)}`}>{body}</a>;
                  })}
                </div>
                <p className="mt-2 text-sm text-dim">{busy ? "Opening Steam…" : me?.user ? "Your report is copied and the player opens on Steam. You press Submit there." : "You'll sign in with Steam first (free, we only receive your public SteamID), then it's one click."}</p>
                {me?.user && reason && !busy && <button type="button" className="btn btn-primary mt-3" onClick={() => void report()}>Report on Steam · {reasonLabel(reason)}</button>}
              </div>
              <p className="text-xs text-dim">Report honestly and only what you saw. CS2Police cannot submit reports for you and cannot promise any outcome; Valve decides.</p>
            </div>
          )}
        </div>
      )}

      {done && (
        <div className="mt-6 space-y-5 border-t border-line pt-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Ready to submit{done.caseId ? " · case saved" : ""}</p>
              <p className="display mt-1 text-2xl font-bold">{done.name ?? "Player"} · {reasonLabel(done.reason)}</p>
              {done.caseId && <p className="mono mt-1 text-sm text-mute">{done.caseId}</p>}
            </div>
            <span className="badge badge-blue">Not submitted yet</span>
          </div>
          <Notice title={done.opened ? "Steam opened in a new tab. Finish there:" : "Open the player on Steam and finish there:"}>
            <ol className="mt-1 list-decimal space-y-1 pl-5 marker:text-blue-2">
              <li>On the profile, select <strong>…</strong> (More) → <strong>Report Player</strong>.</li>
              <li>Choose the reason, pick Counter-Strike 2 where asked, and <strong>paste</strong> {done.copied ? "(your report is already copied)" : "the text below"}.</li>
              <li>Press <strong>Submit</strong>.</li>
            </ol>
          </Notice>
          <div>
            <label htmlFor="ra-text" className="label">Your report text</label>
            <textarea id="ra-text" className="textarea mono text-sm" rows={Math.min(8, done.text.split("\n").length + 1)} readOnly value={done.text} onFocus={(e) => e.currentTarget.select()} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void recopy()}>{recopied ? "Copied" : done.copied ? "Copy again" : "Copy report text"}</button>
            <a className="btn btn-ghost" href={steamReportUrl(done.steamId, done.reason, done.text)} target="_blank" rel="noopener nofollow">Open on Steam</a>
            <a className="btn btn-ghost" href={steamAppUrl(done.steamId)}>Open in Steam app</a>
            {done.caseId && <Link className="btn btn-ghost" href={`/cases/${done.caseId}`}>View case</Link>}
            <button type="button" className="btn btn-ghost" onClick={() => { setDone(null); setProfile(null); setInput(""); setReason(""); setCtx(""); setEvidence(""); setError(null); }}>Report another</button>
          </div>
          <ExtensionHint />
          <ChatBrag reason={done.reason} />
          <p className="text-sm text-dim">Reporting a player from a match you just played? The in-game report (scoreboard → player → Report) attaches the match for Valve automatically. Use the same reason there.</p>
          {done.caseId && <p className="text-sm text-dim">After you submit, open the case and mark it as submitted to keep your own record and turn on ban tracking for this account.</p>}
        </div>
      )}
    </div>
  );
}


/** After a report: a ready line for the in-game chat, as plain text, as a console command, or bound to one key. */
function ChatBrag({ reason }: { reason: string }) {
  const [key, setKey] = useState<ChatBindKey>("F8");
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied((c) => (c === id ? null : c)), 2000); } catch {}
  };
  const rows: [string, string, string, string][] = [
    ["bind", `One key: press ${key} in a match`, chatBindCommand(reason, key), "Paste once into the CS2 console. From then on, pressing the key sends the line to chat."],
    ["say", "Console command", chatSayCommand(reason), "Paste into the CS2 console to send it once."],
    ["line", "Chat line", chatLine(reason), "Paste straight into the chat box."],
  ];
  return (
    <section className="rounded-xl border border-line-2 bg-[#0c1524] p-4" aria-labelledby="ra-chat">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="ra-chat" className="text-base font-bold">Tell the lobby you reported</h3>
        <label className="flex items-center gap-2 text-sm text-mute">Key
          <select className="input h-9 w-auto py-0" value={key} onChange={(e) => setKey(e.target.value as ChatBindKey)}>
            {CHAT_BIND_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-1 text-sm text-mute">Send it after you have submitted the report in Steam. The line names no player, only that you reported.</p>
      <ul className="mt-3 grid gap-3">
        {rows.map(([id, label, text, hint]) => (
          <li key={id} className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
              <code className="mono min-w-0 flex-1 break-all rounded-lg border border-line bg-ink px-3 py-2 text-sm text-silver">{text}</code>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy(id, text)}>{copied === id ? "Copied" : "Copy"}</button>
            </div>
            <p className="mt-1 text-xs text-dim">{hint}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}


/** Shown only when the CS2Police browser extension is installed (it marks the page): it fills Steam's form. */
function ExtensionHint() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => { setVersion(document.documentElement.dataset.cs2pExt ?? null); }, []);
  if (!version) return null;
  return <p className="rounded-lg border border-line-2 bg-[#0c1524] p-3 text-sm text-mute"><span className="badge badge-ok mr-2">Extension active</span>The CS2Police extension opens Steam’s report form and fills in the reason and text for you. Check it, then press Submit in Steam.</p>;
}
