"use client";
import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Live countdown to the real end date. The first render (server and hydration) shows placeholders of the same
 * size, so nothing shifts when the clock starts.
 */
export function Countdown({ endsAt, compact = false }: { endsAt: string; compact?: boolean }) {
  const end = Date.parse(endsAt);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : Math.max(0, end - now);
  if (left === 0) return <p className="mono text-sm font-semibold text-mute">Entries are closed. Winners will be announced here.</p>;
  const s = left === null ? null : Math.floor(left / 1000);
  const parts: [string, string][] = [
    ["days", s === null ? "--" : String(Math.floor(s / 86400))],
    ["hours", s === null ? "--" : pad(Math.floor((s % 86400) / 3600))],
    ["min", s === null ? "--" : pad(Math.floor((s % 3600) / 60))],
    ["sec", s === null ? "--" : pad(s % 60)],
  ];
  return (
    <div role="timer" aria-label="Time left to enter" className={`grid grid-cols-4 ${compact ? "max-w-[17rem] gap-1.5" : "max-w-sm gap-2"}`}>
      {parts.map(([label, value]) => (
        <div key={label} className={`rounded-lg border border-line-2 bg-[#0c1524] text-center ${compact ? "px-1 py-1.5" : "px-1 py-2.5"}`}>
          <span className={`mono block font-bold leading-none text-silver ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`} suppressHydrationWarning>{value}</span>
          <span className="mt-1 block text-[.68rem] font-semibold uppercase tracking-wider text-dim">{label}</span>
        </div>
      ))}
    </div>
  );
}
