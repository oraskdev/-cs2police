"use client";
import Link from "next/link";
import { useState } from "react";

export function Unsubscribe({ a, t }: { a: string; t: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  if (!a || !t) return <p role="alert" className="mt-4 text-danger">This link is incomplete. Open My skins to manage your alerts.</p>;
  async function go() {
    setState("busy");
    try {
      const r = await fetch("/api/skins/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ a, t }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { setState("done"); setMsg(j.found ? "Done. This alert will not send emails any more." : "This alert no longer exists, so it sends nothing."); }
      else { setState("error"); setMsg(j.error ?? "That did not work."); }
    } catch { setState("error"); setMsg("Network error. Please try again."); }
  }
  return (
    <div className="mt-5">
      {state === "done" ? <p role="status" className="text-silver">{msg}</p> : <button type="button" className="btn btn-primary" disabled={state === "busy"} onClick={() => void go()}>{state === "busy" ? "Working…" : "Stop emails for this alert"}</button>}
      {state === "error" && <p role="alert" className="mt-2 text-danger">{msg}</p>}
      <p className="mt-4 text-sm"><Link href="/skins/portfolio#alerts" className="text-blue-2 underline underline-offset-2">Manage all alerts</Link></p>
    </div>
  );
}
