"use client";
import Link from "next/link";
import { useState } from "react";
import { REPORT_LABEL, REPORT_REASONS, LIBRARY_RATING_MIN, type ReportReason } from "@/lib/config-library/constants";

type Rating = { enough: boolean; average: number | null; count: number; mine: number | null };

async function post(slug: string, payload: Record<string, unknown>) {
  const r = await fetch(`/api/configs/${slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `Request failed (${r.status})`);
  return j;
}

export function CopyDownload({ slug, text }: { slug: string; text: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-primary btn-sm" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setMsg("Copied. Paste it into a .cfg file in your CS2 cfg folder."); } catch { setMsg("Copy failed. Select the text and copy it manually."); return; }
        void post(slug, { action: "copy" }).catch(() => {});
      }}>Copy config</button>
      <a className="btn btn-ghost btn-sm" href={`/api/configs/${slug}/download`} download rel="nofollow">Download .cfg</a>
      <span aria-live="polite" className="text-sm text-mute">{msg}</span>
    </div>
  );
}

export function Community({ slug, signedIn, owner, rating: r0, favorited: f0, favoriteCount: fc0 }: { slug: string; signedIn: boolean; owner: boolean; rating: Rating; favorited: boolean; favoriteCount: number }) {
  const [rating, setRating] = useState(r0);
  const [fav, setFav] = useState({ on: f0, count: fc0 });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [reason, setReason] = useState<ReportReason>("cheat");
  const [message, setMessage] = useState("");
  const [reporting, setReporting] = useState(false);
  const run = async (fn: () => Promise<void>) => { setErr(null); setMsg(null); try { await fn(); } catch (e) { setErr((e as Error).message); } };

  return (
    <div className="grid gap-3">
      <div>
        <p className="text-sm text-mute">
          {rating.average !== null ? <>Average <strong className="text-silver">★ {rating.average}</strong> from {rating.count} ratings</> : <>{rating.count} rating{rating.count === 1 ? "" : "s"} so far (the average is shown from {LIBRARY_RATING_MIN})</>}
          {" · "}{fav.count} favourite{fav.count === 1 ? "" : "s"}
        </p>
        {signedIn && !owner && (
          <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" aria-pressed={rating.mine === s} aria-label={`${s} star${s > 1 ? "s" : ""}`} className={`btn btn-sm ${rating.mine !== null && s <= rating.mine ? "btn-primary" : "btn-ghost"}`}
                onClick={() => run(async () => { setRating(((await post(slug, { action: "rate", stars: s })) as { rating: Rating }).rating); })}>★</button>
            ))}
            {rating.mine !== null && <button type="button" className="btn btn-ghost btn-sm" onClick={() => run(async () => { setRating(((await post(slug, { action: "rate", stars: null })) as { rating: Rating }).rating); })}>Clear</button>}
            <button type="button" className="btn btn-ghost btn-sm" aria-pressed={fav.on} onClick={() => run(async () => { const j = (await post(slug, { action: "favorite", on: !fav.on })) as { favorited: boolean; favoriteCount: number }; setFav({ on: j.favorited, count: j.favoriteCount }); })}>{fav.on ? "★ Favourited" : "☆ Favourite"}</button>
          </div>
        )}
        {!signedIn && <p className="mt-2 text-sm text-mute"><Link className="text-blue-2 underline" href={`/signin?next=${encodeURIComponent(`/configs/${slug}`)}`}>Sign in with Steam</Link> to rate, favourite or report.</p>}
      </div>
      {signedIn && !owner && (
        <div>
          {!reporting ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReporting(true)}>Report this config</button> : (
            <form className="grid gap-2 rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await post(slug, { action: "report", reason, message }); setReporting(false); setMsg("Thanks. A moderator will review this config."); }); }}>
              <label className="grid gap-1 text-sm text-mute">Reason
                <select className="select" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>{REPORT_REASONS.map((r) => <option key={r} value={r}>{REPORT_LABEL[r]}</option>)}</select>
              </label>
              <label className="grid gap-1 text-sm text-mute">Details (optional)
                <textarea className="input min-h-20" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
              </label>
              <div className="flex gap-2"><button className="btn btn-primary btn-sm">Send report</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setReporting(false)}>Cancel</button></div>
            </form>
          )}
        </div>
      )}
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      {msg && <p role="status" className="text-sm text-emerald-200">{msg}</p>}
    </div>
  );
}

export function Unpublish({ slug }: { slug: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-ghost btn-sm text-red-300" disabled={busy} onClick={async () => {
        if (!confirm("Unpublish this config from the library? Your vault copy stays exactly as it is.")) return;
        setBusy(true); setErr(null);
        try { await post(slug, { action: "unpublish" }); location.reload(); } catch (e) { setErr((e as Error).message); setBusy(false); }
      }}>Unpublish</button>
      {err && <span role="alert" className="text-sm text-red-300">{err}</span>}
    </span>
  );
}
