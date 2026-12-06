"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProfileResult } from "@/lib/steam/api";
import { track } from "@/components/client-ui";
import { SteamSignIn, useMe } from "@/components/HeaderClient";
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

type Draft = { id: string; steamId: string; name: string | null; reason: string; matchContext: string; evidence: string; createdAt: string };

function localId() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(8));
  return "LOCAL-" + Array.from(b, (x) => a[x % a.length]).join("");
}

export default function ReportAssistant() {
  const router = useRouter();
  const me = useMe();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [reason, setReason] = useState("");
  const [ctx, setCtx] = useState("");
  const [evidence, setEvidence] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  async function find(v: string) {
    if (!v.trim() || busy) return;
    setBusy(true); setError(null); setProfile(null); setDraft(null);
    const r = await doLookup(v.trim(), true);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setProfile(r.data.profile);
    track("report_profile_found", "report-cs2-player");
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const id = q.get("id") ?? q.get("q");
    if (id) { setInput(id); void find(id); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function prepare() {
    if (!profile?.summary || !reason || !confirm || busy) return;
    setError(null);
    if (me?.user) {
      setBusy(true);
      try {
        const res = await fetch("/api/cases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetSteamId: profile.steamId, reason, matchContext: ctx || undefined, evidence: evidence || undefined }) });
        const j = await res.json();
        setBusy(false);
        if (!res.ok) return setError(j.error ?? "Could not prepare the case.");
        track("case_prepared", "report-cs2-player", { saved: true });
        router.push(`/cases/${j.case.publicId}${j.deduplicated ? "?existing=1" : ""}`);
      } catch { setBusy(false); setError("Network error — the case was not saved. Please try again."); }
      return;
    }
    const d: Draft = { id: localId(), steamId: profile.steamId, name: profile.summary.personaName, reason, matchContext: ctx, evidence, createdAt: new Date().toISOString() };
    try { localStorage.setItem("cs2p:draft-case", JSON.stringify(d)); } catch {}
    setDraft(d);
    track("case_prepared", "report-cs2-player", { saved: false });
  }

  const step = draft ? 3 : profile?.summary ? 2 : 1;
  return (
    <div>
      <ol className="mb-5 flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider" aria-label="Progress">
        {["Find player", "Describe what happened", "Submit it yourself in Steam"].map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? "step" : undefined} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${step === i + 1 ? "border-blue bg-[rgba(66,141,255,.14)] text-silver" : step > i + 1 ? "border-line-2 text-mute" : "border-line text-dim"}`}>
            <span className="mono">{i + 1}</span>{s}
          </li>
        ))}
      </ol>

      <form onSubmit={(e) => { e.preventDefault(); void find(input); }} noValidate>
        <label htmlFor="ra-in" className="label">Steam profile URL, custom URL or SteamID64 of the player</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="ra-in" className="input mono flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://steamcommunity.com/profiles/7656119…" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} aria-describedby="ra-msg" aria-invalid={!!error && !profile} />
          <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>{busy && !profile ? "Finding…" : "Find player"}</button>
        </div>
        <p id="ra-msg" className={`mt-2 text-sm ${error ? "text-danger" : "text-dim"}`} role={error ? "alert" : undefined}>{error ?? "Only steamcommunity.com links are accepted. We read public data; nothing is sent to Steam on your behalf."}</p>
      </form>

      {profile && !draft && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          <ProfileCard p={profile} showActions={false} />
          {profile.summary && (
            <form className="mt-6 space-y-5" onSubmit={(e) => { e.preventDefault(); void prepare(); }}>
              <fieldset>
                <legend className="label">What are you reporting? (matches CS2’s own categories)</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {REASONS.map(([v, l, d]) => (
                    <label key={v} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${reason === v ? "border-blue bg-[rgba(66,141,255,.1)]" : "border-line hover:border-line-2"}`}>
                      <input type="radio" name="reason" value={v} checked={reason === v} onChange={() => setReason(v)} className="mt-0.5" />
                      <span><span className="block font-semibold text-silver">{l}</span><span className="block text-sm text-mute">{d}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor="ra-ctx" className="label">Match context <span className="font-normal text-dim">(optional)</span></label>
                <input id="ra-ctx" className="input" value={ctx} onChange={(e) => setCtx(e.target.value)} maxLength={600} placeholder="e.g. Premier, Mirage, 5 Dec 2026 ~21:30 CET, rounds 4, 9 and 13" />
              </div>
              <div>
                <label htmlFor="ra-ev" className="label">Your notes / evidence references <span className="font-normal text-dim">(optional)</span></label>
                <textarea id="ra-ev" className="textarea" rows={4} value={evidence} onChange={(e) => setEvidence(e.target.value)} maxLength={4000} placeholder="What you saw, demo round and tick numbers, clip names. Describe behaviour — avoid insults or personal details." />
                <p className="hint">Private to you. Saved notes are encrypted and automatically removed after the retention period. File uploads are not offered.</p>
              </div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-[#cdd8ea]">
                <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5" />
                <span>I understand CS2Police does not submit reports, cannot verify my report with Valve and cannot promise any outcome. I will not use this to harass anyone.</span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary" disabled={!reason || !confirm || busy}>{busy ? "Preparing…" : me?.user ? "Prepare and save private case" : "Prepare case"}</button>
                {me && !me.user && <span className="text-sm text-dim">Not signed in: the case stays in this browser only.</span>}
              </div>
            </form>
          )}
        </div>
      )}

      {draft && (
        <div className="mt-6 space-y-5 border-t border-line pt-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Case prepared · not saved to an account</p>
              <p className="display mono mt-1 text-2xl font-bold">{draft.id}</p>
            </div>
            <span className="badge badge-blue">Status: prepared</span>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-dim">Player</dt><dd className="break-words text-silver">{draft.name} · <span className="mono">{draft.steamId}</span></dd></div>
            <div><dt className="text-dim">Prepared</dt><dd className="text-silver">{new Date(draft.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
            <div><dt className="text-dim">Reason you selected</dt><dd className="text-silver">{REASONS.find((r) => r[0] === draft.reason)?.[1]}</dd></div>
            {draft.matchContext && <div><dt className="text-dim">Match context</dt><dd className="break-words text-silver">{draft.matchContext}</dd></div>}
            {draft.evidence && <div className="sm:col-span-2"><dt className="text-dim">Your notes</dt><dd className="whitespace-pre-wrap break-words text-silver">{draft.evidence}</dd></div>}
          </dl>
          <Notice title="Now submit the report yourself">Nothing has been sent to Valve. Use one of the official routes below from your own Steam account.</Notice>
          <SubmitSteps steamId={draft.steamId} />
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-4">
            <p className="min-w-0 flex-1 text-sm text-mute">Sign in with Steam to keep this case, track its status and optionally watch for public ban changes. We only receive your public SteamID — never your password.</p>
            <SteamSignIn className="btn btn-primary" />
            <button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setProfile(null); setInput(""); setReason(""); setCtx(""); setEvidence(""); setConfirm(false); try { localStorage.removeItem("cs2p:draft-case"); } catch {} }}>Start another</button>
          </div>
        </div>
      )}
    </div>
  );
}
