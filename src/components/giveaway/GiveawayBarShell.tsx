"use client";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";

/** The visible bar. Dismissal is remembered per giveaway id in localStorage. */
export function GiveawayBarShell({ storageKey, startsAt, endsAt, text }: { storageKey: string; startsAt: number; endsAt: number; text: string }) {
  const [hidden, setHidden] = useState(false);
  // Covers client-side navigation into the public layout, where the inline pre-paint script does not run.
  useLayoutEffect(() => {
    try {
      const now = Date.now();
      if (localStorage.getItem(storageKey) === "1" || now >= endsAt || now < startsAt) setHidden(true);
    } catch {}
  }, [storageKey, startsAt, endsAt]);
  if (hidden) return null;
  return (
    <div id="gw-bar" role="region" aria-label="Giveaway announcement" className="relative z-40 border-b border-[#2f5fae] bg-[linear-gradient(90deg,#10203a,#17355f_50%,#10203a)]">
      <div className="container-x flex min-h-11 items-center gap-2 py-1.5">
        <Link href="/giveaway#enter" className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-center text-sm font-semibold leading-snug text-silver hover:text-white">
          <span className="min-w-0">{text}</span>
          <span aria-hidden="true" className="hidden text-dim sm:inline">—</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-blue-2 underline underline-offset-4">enter free <span aria-hidden="true">→</span></span>
        </Link>
        <button
          type="button"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-mute hover:bg-[rgba(66,141,255,.14)] hover:text-silver"
          aria-label="Dismiss giveaway announcement"
          onClick={() => { try { localStorage.setItem(storageKey, "1"); } catch {} setHidden(true); }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
    </div>
  );
}
