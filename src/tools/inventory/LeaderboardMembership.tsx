"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

type Status = { listed: boolean; hidden: boolean; excluded: boolean; excludedBy: "self" | "staff" | null };
type State = { signedIn: boolean; status: Status | null } | null;

/**
 * Removal controls on every leaderboard page: one-click removal for the signed-in owner, and a short request form
 * for anyone else. The board itself is cached and identical for every visitor.
 */
export function LeaderboardMembership() {
  const router = useRouter();
  const id = useId();
  const [st, setSt] = useState<State>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    fetch("/api/inventory/leaderboard", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (on && j) setSt(j as State); }).catch(() => {});
    return () => { on = false; };
  }, []);

  async function own(method: "POST" | "DELETE") {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/inventory/leaderboard", { method });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { setSt({ signedIn: true, status: j.status ?? null }); router.refresh(); } else setErr(j.error ?? "That did not work. Please try again.");
    } catch { setErr("Network error. Nothing was changed."); }
    setBusy(false);
  }

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    setBusy(true); setFormErr(null); setSent(null);
    try {
      const res = await fetch("/api/inventory/removal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: input.trim(), note: note.trim() || undefined }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { setSent(j.alreadyExcluded ? "That account is already excluded from the leaderboard." : `Request received${j.reference ? ` (reference ${j.reference})` : ""}. Staff review removal requests and exclude the account.`); setInput(""); setNote(""); }
      else setFormErr(j.error ?? "That did not work. Please try again.");
    } catch { setFormErr("Network error. Nothing was sent."); }
    setBusy(false);
  }

  const s = st?.status;
  return (
    <div id="remove" className="panel scroll-mt-24 p-4 sm:p-5">
      <p className="display text-lg font-semibold">Remove an account</p>
      <p className="mt-1 text-sm leading-relaxed text-mute">The simplest way to leave is to set your Steam inventory to private: the account disappears at the next refresh. To remove it now and keep it off:</p>

      {st?.signedIn && s ? (
        <div className="mt-3">
          {s.excluded ? (
            <>
              <p className="text-sm text-silver">{s.excludedBy === "self" ? "Your account is removed and will not be added again." : "Your account is excluded by the site team."}</p>
              {s.excludedBy === "self" && <button type="button" className="btn btn-ghost btn-sm mt-2" disabled={busy} onClick={() => void own("POST")}>{busy ? "Working…" : "List my account again"}</button>}
            </>
          ) : (
            <>
              <p className="text-sm text-silver">{s.listed ? "Your account is on the leaderboard." : "Your account is not listed right now."}</p>
              <button type="button" className="btn btn-primary btn-sm mt-2" disabled={busy} onClick={() => void own("DELETE")}>{busy ? "Working…" : "Remove my account from the leaderboard"}</button>
            </>
          )}
          {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
        </div>
      ) : (
        <p className="mt-3 text-sm text-mute"><Link href="/signin?next=/inventory-leaderboard" rel="nofollow" className="text-blue-2 underline underline-offset-2">Sign in with Steam</Link> to remove your own account with one click, immediately.</p>
      )}

      <form onSubmit={request} className="mt-4 border-t border-line pt-4" noValidate>
        <p className="text-sm font-semibold text-silver">Request removal without signing in</p>
        <label htmlFor={`${id}-a`} className="label mt-2">SteamID64 or profile URL</label>
        <input id={`${id}-a`} className="input mono" value={input} onChange={(e) => setInput(e.target.value)} maxLength={200} autoComplete="off" spellCheck={false} placeholder="7656119…" />
        <label htmlFor={`${id}-n`} className="label mt-2">Note (optional)</label>
        <textarea id={`${id}-n`} className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        <button type="submit" className="btn btn-ghost btn-sm mt-3" disabled={busy || !input.trim()}>{busy ? "Sending…" : "Request removal"}</button>
        {sent && <p role="status" className="mt-2 text-sm text-silver">{sent}</p>}
        {formErr && <p role="alert" className="mt-2 text-sm text-danger">{formErr}</p>}
      </form>
    </div>
  );
}
