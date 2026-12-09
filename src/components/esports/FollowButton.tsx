"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Star button to follow a pro team or tournament. Public esports pages stay cached for everyone: the signed-in
 * state and the user's follows are read in the browser from /api/esports/follows (one request per page view).
 */
type Kind = "team" | "tournament";
type State = { loaded: boolean; signedIn: boolean; team: Set<number>; tournament: Set<number> };

let state: State = { loaded: false, signedIn: false, team: new Set(), tournament: new Set() };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const set = (s: State) => { state = s; emit(); };

function load() {
  if (inflight) return inflight;
  inflight = fetch("/api/esports/follows", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : { signedIn: false, teams: [], tournaments: [] }))
    .then((d: { signedIn?: boolean; teams?: number[]; tournaments?: number[] }) => set({ loaded: true, signedIn: !!d.signedIn, team: new Set(d.teams ?? []), tournament: new Set(d.tournaments ?? []) }))
    .catch(() => set({ ...state, loaded: true }));
  return inflight;
}

const SERVER: State = { loaded: false, signedIn: false, team: new Set(), tournament: new Set() };
/** The current user's follows, shared by every star on the page. */
export function useFollows(enabled = true): State {
  useEffect(() => { if (enabled) void load(); }, [enabled]);
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => SERVER);
}

async function toggle(kind: Kind, id: number, follow: boolean): Promise<string | null> {
  const prev = state;
  const next = new Set(state[kind]);
  if (follow) next.add(id); else next.delete(id);
  set({ ...state, [kind]: next });
  try {
    const r = await fetch("/api/esports/follows", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id, follow }) });
    const d = (await r.json().catch(() => ({}))) as { error?: string; teams?: number[]; tournaments?: number[] };
    if (!r.ok) { set(prev); return d.error ?? "Could not update. Try again."; }
    set({ loaded: true, signedIn: true, team: new Set(d.teams ?? []), tournament: new Set(d.tournaments ?? []) });
    return null;
  } catch {
    set(prev);
    return "Network error. Try again.";
  }
}

export function FollowButton({ kind, id, name, initial, compact = false }: { kind: Kind; id: number; name: string; initial?: boolean; compact?: boolean }) {
  const s = useFollows();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const following = s.loaded ? s[kind].has(id) : !!initial;
  const label = following ? `Unfollow ${name}` : `Follow ${name}`;

  if (s.loaded && !s.signedIn) {
    const next = typeof window === "undefined" ? "/esports" : window.location.pathname;
    return <a href={`/signin?next=${encodeURIComponent(next)}`} className="btn btn-ghost btn-sm" aria-label={`Sign in to follow ${name}`} title="Sign in to follow"><Star on={false} />{!compact && <span>Follow</span>}</a>;
  }
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        className={`btn btn-sm ${following ? "btn-primary" : "btn-ghost"}`}
        aria-pressed={following}
        aria-label={label}
        title={label}
        disabled={busy || (!s.loaded && initial === undefined)}
        data-testid={`follow-${kind}-${id}`}
        onClick={async () => { setBusy(true); setError(null); setError(await toggle(kind, id, !following)); setBusy(false); }}
      >
        <Star on={following} />{!compact && <span>{following ? "Following" : "Follow"}</span>}
      </button>
      {error && <span role="alert" className="mt-1 text-xs text-danger">{error}</span>}
    </span>
  );
}

function Star({ on }: { on: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" className="shrink-0">
      <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
