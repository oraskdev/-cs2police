"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { SteamSignIn, useMe } from "@/components/HeaderClient";

type Ctx = { signedIn: boolean | null; voted: Set<string>; setVoted: (id: string, on: boolean) => void };
const VotesCtx = createContext<Ctx>({ signedIn: null, voted: new Set(), setVoted: () => {} });

/** Loads which roadmap items the signed-in visitor has voted for (one request for the whole page). */
export function RoadmapVotesProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const signedIn = me ? !!me.user : null;
  const [voted, setVotedSet] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!signedIn) return;
    let on = true;
    fetch("/api/feedback/votes", { credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<{ itemIds: string[] }>) : { itemIds: [] }))
      .then((j) => { if (on) setVotedSet(new Set(j.itemIds)); })
      .catch(() => {});
    return () => { on = false; };
  }, [signedIn]);
  const setVoted = (id: string, v: boolean) => setVotedSet((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; });
  return <VotesCtx.Provider value={{ signedIn, voted, setVoted }}>{children}</VotesCtx.Provider>;
}

export function RoadmapSignInHint() {
  const { signedIn } = useContext(VotesCtx);
  if (signedIn !== false) return null;
  return <div className="flex flex-wrap items-center gap-3 text-sm text-mute"><span>Sign in to vote and to suggest features.</span><SteamSignIn /></div>;
}

/** Shows the real vote count. Votes are only accepted on items that are open for votes or planned. */
export function VoteButton({ id, title, initialCount, votable }: { id: string; title: string; initialCount: number; votable: boolean }) {
  const { signedIn, voted, setVoted } = useContext(VotesCtx);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const on = voted.has(id);
  const label = `${count} vote${count === 1 ? "" : "s"}`;

  if (!votable || !signedIn) {
    return <span className="inline-flex min-w-[4.5rem] flex-col items-center rounded-lg border border-line px-2 py-1 text-center"><span className="mono text-lg font-bold text-silver">{count}</span><span className="text-[.7rem] text-dim">vote{count === 1 ? "" : "s"}</span></span>;
  }
  async function toggle() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/feedback/votes", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: id, on: !on }) });
      const j = (await r.json().catch(() => ({}))) as { voted?: boolean; voteCount?: number; error?: string };
      if (!r.ok || typeof j.voteCount !== "number") throw new Error(j.error ?? "Your vote could not be saved.");
      setCount(j.voteCount); setVoted(id, !!j.voted);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Your vote could not be saved.");
    }
    setBusy(false);
  }
  return (
    <span className="inline-flex flex-col items-center">
      <button type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={on} aria-label={`Vote for: ${title} (${label})`}
        className={`inline-flex min-w-[4.5rem] flex-col items-center rounded-lg border px-2 py-1 ${on ? "border-blue text-blue-2" : "border-line-2 text-silver hover:border-blue"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 5 4 15h16z" /></svg>
        <span className="mono text-lg font-bold">{count}</span>
        <span className="text-[.7rem] text-dim">{on ? "voted" : "vote"}</span>
      </button>
      {err && <span role="status" className="mt-1 max-w-[10rem] text-center text-xs text-danger">{err}</span>}
    </span>
  );
}
