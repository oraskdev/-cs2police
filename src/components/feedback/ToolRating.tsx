"use client";
import { useEffect, useState } from "react";
import { SteamSignIn, useMe } from "@/components/HeaderClient";
import { RATING_MIN_COUNT, type RatingSummary } from "@/lib/feedback-shared";

function Star({ filled }: { filled: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

/**
 * Real ratings only: the average and count appear once at least RATING_MIN_COUNT different signed-in users
 * have rated the tool. No structured-data rating markup is emitted.
 */
export function ToolRating({ slug, name }: { slug: string; name: string }) {
  const me = useMe();
  const [sum, setSum] = useState<RatingSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const signedIn = !!me?.user;

  useEffect(() => {
    let on = true;
    fetch(`/api/feedback/ratings?tool=${encodeURIComponent(slug)}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<RatingSummary>) : Promise.reject(new Error("load"))))
      .then((j) => { if (on) setSum(j); })
      .catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [slug, signedIn]);

  async function send(method: "POST" | "DELETE", payload: Record<string, unknown>) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/feedback/ratings", { method, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool: slug, ...payload }) });
      const j = (await r.json().catch(() => ({}))) as RatingSummary & { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Your rating could not be saved.");
      setSum(j);
      setMsg(method === "DELETE" ? "Your rating was removed." : "Thanks, your rating was saved.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Your rating could not be saved.");
    }
    setBusy(false);
  }

  return (
    <div className="panel p-5" data-testid="tool-rating">
      <h2 className="display text-base font-semibold">Rate this tool</h2>
      <p className="mt-2 text-sm text-mute" aria-live="polite">
        {failed ? "Ratings could not be loaded right now." : !sum ? "Loading ratings…" : sum.enough && sum.average !== null && sum.count !== null
          ? <><span className="font-semibold text-silver">{sum.average.toFixed(1)} out of 5</span> from {sum.count} rating{sum.count === 1 ? "" : "s"} by signed-in users.</>
          : <>Not enough ratings yet. An average is shown once {RATING_MIN_COUNT} people have rated this tool.</>}
      </p>
      {me && !signedIn && <div className="mt-3"><p className="mb-2 text-sm text-mute">Sign in to rate the {name}.</p><SteamSignIn label="Sign in with Steam to rate" /></div>}
      {signedIn && sum && (
        <div className="mt-3">
          <div role="radiogroup" aria-label={`Your rating for the ${name}`} className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={sum.mine === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} disabled={busy}
                onClick={() => void send("POST", { stars: n })}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border border-transparent hover:border-line-2 ${sum.mine !== null && n <= sum.mine ? "text-warn" : "text-dim hover:text-silver"}`}>
                <Star filled={sum.mine !== null && n <= sum.mine} />
              </button>
            ))}
          </div>
          {sum.mine !== null && <button type="button" className="mt-2 text-xs text-mute underline underline-offset-2 hover:text-silver" disabled={busy} onClick={() => void send("DELETE", {})}>Remove my rating</button>}
        </div>
      )}
      {msg && <p role="status" className="mt-2 text-xs text-mute">{msg}</p>}
    </div>
  );
}
