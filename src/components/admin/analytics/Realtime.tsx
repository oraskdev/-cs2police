"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type State = { visitors: number | null; at: string | null; error: boolean };

/** Real-time visitors: polls our own admin API every 30 seconds (paused while the tab is hidden). */
export function RealtimeVisitors({ initial, initialAt, windowMin, query, href }: { initial: number | null; initialAt: string; windowMin: number; query: string; href: string }) {
  const [s, setS] = useState<State>({ visitors: initial, at: initialAt, error: false });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await fetch(`/api/admin/analytics/realtime${query}`, { cache: "no-store" });
        if (!r.ok) throw new Error();
        const j = (await r.json()) as { visitors: number; at: string };
        if (alive) setS({ visitors: j.visitors, at: j.at, error: false });
      } catch { if (alive) setS((p) => ({ ...p, error: true })); }
    };
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, [query]);
  return (
    <Link href={href} className="panel panel-hover block p-4">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-dim"><span className="live-dot" aria-hidden="true" />Real-time visitors</p>
      <p className="mono mt-1 text-2xl font-bold text-silver" aria-live="polite" aria-atomic="true">{s.visitors === null ? <span className="text-base font-semibold text-mute">Unavailable</span> : s.visitors.toLocaleString("en-US")}</p>
      <p className="mt-1 text-xs text-dim">Active window: {windowMin} min · refreshes every 30 s{s.at ? ` · as of ${s.at.slice(11, 19)} UTC` : ""}</p>
      {s.error && <p className="mt-1 text-xs text-warn" role="status">Last refresh failed — showing the previous value.</p>}
      <p className="mt-2 text-xs font-semibold text-blue-2">View today’s pages →</p>
    </Link>
  );
}
