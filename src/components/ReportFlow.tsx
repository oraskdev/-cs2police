"use client";

import Link from "next/link";
import { steamReportUrl } from "@/tools/steam/reportText";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { track } from "@/components/client-ui";
import { isSteamId64 } from "@/lib/steam/ids";
import type words from "@/i18n/reporting.json";
import type { REPORT_EN } from "@/i18n/sources/home";

const reasons = ["aim_hacking", "wall_hacking", "other_hacking", "griefing", "abusive_comms"];
const key = "cs2p:private-draft:v1";

async function lookup(input:string):Promise<Identity> {
  const res = await fetch("/api/lookup", {method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({input,bareVanity:true,purpose:"report_resolution"})});
  const data = await res.json(), p = data.profile?.summary;
  if (!res.ok || !data.ok || !p?.personaName || p.steamId !== data.steamId || !isSteamId64(p.steamId) ||
      (isSteamId64(input) && input !== p.steamId)) throw new Error("Profile mismatch");
  return p;
}
type Identity = { steamId: string; personaName: string; avatar?: string };
type Saved = { publicId: string; enhanced: boolean; duplicate: boolean };

// Only the query reader suspends. The labels, categories and actions stay in server HTML.
function Query({ onChange }: { onChange: (value: string) => void }) {
  const params = useSearchParams();
  const id = params.get("id");
  useEffect(() => { if (id !== null) onChange(id.slice(0, 200)); }, [id, onChange]);
  return null;
}

export function ReportFlow({ c, w, offer }: { c: Pick<typeof REPORT_EN, "step1" | "step1Lead" | "step2" | "categories">; w: typeof words.en; offer: string | null }) {
  const [preset, setPreset] = useState("");
  const [input, setInput] = useState("");
  const [profile, setProfile] = useState<Identity | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [login, setLogin] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState(false);
  const [fromDemo,setFromDemo] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.cookie = "cs2p_report_consent=; Path=/; Max-Age=0; SameSite=Lax";
    const params = new URLSearchParams(window.location.search);

    try {
      const raw = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      if (!raw || !params.has("restore")) return;
      const draft = JSON.parse(raw);
      if (draft.until > Date.now() && isSteamId64(draft.id) && reasons.includes(draft.reason) && typeof draft.notes === "string") {
        setInput(draft.id);
        setReason(draft.reason);
        setNotes(draft.notes.slice(0, 4000));
        if (draft.fromDemo === true && !params.has("id")) {
          setFromDemo(true);
          setChecking(true);
          void lookup(draft.id).then(p => {
            setProfile(p); track("report_profile_found","report-now");
          }).catch(()=>setError(true)).finally(()=>setChecking(false));
        }
      }
    } catch { /* The draft remains usable without browser storage. */ }
  }, []);

  function resetResult() {
    setError(false); setReady(false); setSaved(null); setCopied(false); setLogin(false);
  }

  useEffect(() => {
    if (preset) {
      setFromDemo(false); setInput(preset); setProfile(null); setConfirmed(false);
      setReason(""); setNotes(""); resetResult();
    }
  }, [preset]);

  async function check() {
    if (!input.trim() || checking || saving) return;
    resetResult(); setProfile(null); setConfirmed(false); setChecking(true);
    try {
      const p = await lookup(input.trim());
      setProfile(p);
      track("report_profile_found", "report-now");
    } catch { setError(true); }
    finally { setChecking(false); }
  }

  const category = c.categories[reasons.indexOf(reason)];
  const valid = profile && confirmed && category;
  const draft = valid ? [profile.personaName, profile.steamId, category.t, notes].filter(Boolean).join("\n") : "";
  const helperUrl = valid && draft.length <= 2500 ? steamReportUrl(profile.steamId,reason,draft) : "";

  async function save() {
    if (!valid || !ready || saving || saved) return;
    setSaving(true); setError(false);
    try {
      const r = await fetch("/api/cases", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetSteamId: profile.steamId, reason, evidence: notes }) });
      if (r.status === 401) { setLogin(true); return; }
      const result = await r.json();
      if (!r.ok || !/^CSP-[A-Z0-9]{6,16}$/.test(result.case?.publicId)) throw Error();
      setSaved({ publicId: result.case.publicId, enhanced: result.case.enhanced, duplicate: result.deduplicated });
      if (!result.deduplicated) track("report_case_saved", "report-now");
    } catch { setError(true); }
    finally { setSaving(false); }
  }

  function signIn() {
    if (!valid) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ id: profile.steamId, reason, notes, until: Date.now() + 900_000 }));
      window.location.assign("/api/auth/steam/login?next=" + encodeURIComponent(window.location.pathname + "?restore=1"));
    } catch { setError(true); }
  }

  return <section className="mt-8 space-y-6" data-clarity-mask="true" aria-busy={checking || saving}>
    {fromDemo && <p className="panel p-4">Replay evidence loaded. Verify the Steam profile and review the category and notes. A percentage alone is insufficient grounds to report.</p>}
    <Suspense fallback={null}><Query onChange={setPreset} /></Suspense>
    <fieldset disabled={saving || checking} className="min-w-0 space-y-6">
      <div className="panel p-5">
        <h2 className="text-xl font-bold"><label htmlFor="report-steam-profile">{c.step1}</label></h2>
        <p className="mt-2 text-sm text-mute">{c.step1Lead}</p>
        <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={e => { e.preventDefault(); void check(); }}>
          <input id="report-steam-profile" dir="ltr" className="input min-w-0 flex-1" maxLength={200} autoComplete="off" placeholder="steamcommunity.com/id/… · SteamID64" value={input}
            onChange={e => { if (fromDemo) { setFromDemo(false); setNotes(""); setReason(""); } setInput(e.target.value); setProfile(null); setConfirmed(false); resetResult(); }} />
          <button className="btn btn-primary" disabled={!input.trim()}>{w.check}{checking && "…"}</button>
        </form>
        <div className={checking || profile ? "mt-4 min-h-44 sm:min-h-32" : ""} aria-live="polite">
        {checking && <p role="status">{w.check}…</p>}
        {profile && <label className="flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" checked={confirmed} onChange={e => { setConfirmed(e.target.checked); resetResult(); }} />
          {profile.avatar?.startsWith("https://") && <img src={profile.avatar} width={40} height={40} alt="" className="rounded" />}
          <bdi className="break-all"><span>{profile.personaName}</span> · {profile.steamId}</bdi>
          <span className="text-sm text-blue-2">{w.confirm}</span>
        </label>}
        {profile && <p className="mt-1 text-xs text-mute">Steam Web API</p>}
        </div>
        {error && !ready && <p role="alert" className="mt-3 text-amber-200">{w.error}</p>}
      </div>
      <fieldset>
        <legend className="text-xl font-bold">{c.step2}</legend>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {c.categories.map((item, i) => <label className="panel cursor-pointer p-4 has-checked:border-blue-400" key={reasons[i]}>
            <input className="me-2" type="radio" name="category" value={reasons[i]} checked={reason === reasons[i]} onChange={() => { setReason(reasons[i]); resetResult(); }} />
            <strong>{item.t}</strong><span className="mt-2 block text-sm text-mute">{item.d}</span>
          </label>)}
        </div>
      </fieldset>
      <label className="block">{w.notes}<textarea className="input mt-2 w-full" rows={3} maxLength={4000} value={notes} onChange={e => { setNotes(e.target.value); resetResult(); }} /></label>
      <button className="btn btn-primary" disabled={!valid || ready} onClick={() => { if (valid) { setReady(true); track("report_draft_ready", "report-now"); } }}>{w.prepare}</button>
    </fieldset>
    {ready && valid && <div className="panel space-y-4 p-5">
      <h2 role="status" className="text-xl font-bold">{w.ready}</h2>
      <textarea aria-label={w.notes} className="input w-full" readOnly rows={5} value={draft} onFocus={e => e.target.select()} />
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(draft); setCopied(true); setError(false); } catch { setError(true); } }}>{copied ? w.copied : w.copy}</button>
        {helperUrl && helperUrl.length < 6000 && <button type="button" className="btn btn-primary" onClick={()=>{
          track("report_steam_open","report-now");
          track("report_extension_open","report-now");
          window.open(helperUrl,"_blank","noopener,noreferrer");
        }}>Fill Steam form with Chrome helper</button>}
        <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer" href={`https://steamcommunity.com/profiles/${profile.steamId}`} onClick={() => track("report_steam_open", "report-now")}>{w.open}</a>
      </div>
      <p className="text-sm text-mute"><Link href="/chrome-extension" className="underline">Install the free Chrome helper</Link> to pass the reviewed text to the Steam profile in a link fragment. Keep private information out of it. If the helper is unavailable or your draft is too long, copy and paste it. Check the account and press Submit on Steam yourself.</p>
      <p className="text-sm text-mute">{w.paid}</p>
      {!saved && <button className="btn btn-ghost" disabled={saving} onClick={login ? signIn : save}>{login ? w.login : w.save}{saving && "…"}</button>}
      {saved && <div className="space-y-3">
        {saved.duplicate && <p role="status" className="text-amber-200">{w.duplicate}</p>}
        <a className="btn btn-ghost me-3" href={`/cases/${saved.publicId}`}>{saved.publicId} ↗</a>
        {offer && !saved.enhanced && !saved.duplicate && <a className="btn btn-primary" href={`/checkout?case=${saved.publicId}`}>Enhanced Report · {offer} →</a>}
      </div>}
      {error && <p role="alert" className="text-amber-200">{w.error}</p>}
    </div>}
  </section>;
}
