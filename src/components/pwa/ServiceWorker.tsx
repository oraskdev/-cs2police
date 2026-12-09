"use client";
import { useEffect, useRef, useState } from "react";
import { LOCALHOST_OPT_IN, applyUpdate, shouldRegister, watchForUpdate } from "@/lib/pwa/update";

type Waiting = Parameters<typeof applyUpdate>[0];

/** Registers /sw.js and shows a small, non-blocking prompt when a new version is waiting. */
export function ServiceWorker() {
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [busy, setBusy] = useState(false);
  const dismissed = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let optIn = false;
    try { optIn = localStorage.getItem(LOCALHOST_OPT_IN) === "1"; } catch {}
    if (!shouldRegister(location, process.env.NODE_ENV === "production", optIn)) return;
    let reg: ServiceWorkerRegistration | null = null;
    const check = () => { if (document.visibilityState === "visible") reg?.update().catch(() => {}); };
    navigator.serviceWorker.register("/sw.js").then((r) => {
      reg = r;
      watchForUpdate(r, navigator.serviceWorker, (w) => { if (!dismissed.current) setWaiting(w); });
    }).catch(() => {});
    // Look for a new version when the tab comes back and once an hour while it stays open.
    document.addEventListener("visibilitychange", check);
    const t = window.setInterval(check, 3600_000);
    return () => { document.removeEventListener("visibilitychange", check); window.clearInterval(t); };
  }, []);

  if (!waiting) return null;
  return (
    <div role="status" aria-live="polite" data-testid="sw-update" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-3 rounded-xl border border-line-2 bg-[#142238] px-4 py-3 text-sm text-silver shadow-lg sm:inset-x-auto sm:right-4">
      <span>A new version of CS2Police is available.</span>
      <span className="flex gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { dismissed.current = true; setWaiting(null); }}>Later</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => { setBusy(true); applyUpdate(waiting, navigator.serviceWorker, () => window.location.reload()); }}>{busy ? "Updating…" : "Reload"}</button>
      </span>
    </div>
  );
}
