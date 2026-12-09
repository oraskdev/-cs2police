"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type S = "working" | "unsubscribed" | "resubscribed" | "error";

export function Unsubscribe({ token, label }: { token: string; label: string }) {
  const [s, setS] = useState<S>("working");
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  async function send(resubscribe: boolean) {
    const r = await fetch(`/api/notifications/unsubscribe?t=${encodeURIComponent(token)}${resubscribe ? "&resubscribe=1" : ""}`, { method: "POST" }).catch(() => null);
    return !!r?.ok;
  }
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void send(false).then((ok) => setS(ok ? "unsubscribed" : "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="panel mt-6 p-5" data-testid="unsubscribe" aria-live="polite">
      {s === "working" && <p className="text-mute">Unsubscribing you from {label}…</p>}
      {s === "unsubscribed" && (
        <>
          <p className="text-silver" role="status">You are unsubscribed from {label}. We will not email you about this again.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); setS((await send(true)) ? "resubscribed" : "error"); setBusy(false); }}>Undo</button>
            <Link className="btn btn-ghost btn-sm" href="/dashboard?tab=notifications">All notification settings</Link>
          </div>
        </>
      )}
      {s === "resubscribed" && <p className="text-silver" role="status">Done: {label} are switched back on. <Link className="text-blue-2 underline" href="/dashboard?tab=notifications">Notification settings</Link></p>}
      {s === "error" && (
        <div role="alert">
          <p className="text-silver">That did not work. Please try again in a moment.</p>
          <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={async () => setS((await send(false)) ? "unsubscribed" : "error")}>Try again</button>
        </div>
      )}
    </div>
  );
}
