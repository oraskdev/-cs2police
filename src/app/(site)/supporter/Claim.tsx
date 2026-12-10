"use client";

import Link from "next/link";
import { useState } from "react";

type Pack = { practiceConfig: string; trainingCsv: string; sessions: number; from: string; through: string };

function record(step: "verify" | "verified" | "practice_download" | "log_download") {
  const client = window as Window & { clarity?: (command: "event", name: string) => void };
  try { client.clarity?.("event", "supporter_" + step); } catch { /* Optional analytics. */ }
}

function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  record(type === "text/csv" ? "log_download" : "practice_download");
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Claim({ signedIn }: { signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pack, setPack] = useState<Pack | null>(null);
  async function verify() {
    record("verify");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/supporter/claim", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to verify your Steam name.");
      setPack(body);
      record("verified");
    } catch (e) { setError(e instanceof Error ? e.message : "Check your connection and try again."); }
    finally { setBusy(false); }
  }
  if (!signedIn) return <a className="btn btn-primary" href="/api/auth/steam/login?next=%2Fsupporter" rel="nofollow">Sign in with Steam to claim your perks</a>;
  if (!pack) return <div><button className="btn btn-primary" type="button" disabled={busy} onClick={verify}>{busy ? "Checking Steam…" : "Verify my name and unlock perks"}</button>{error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}</div>;
  return <div className="space-y-4">
    <p role="status" className="font-semibold text-ok">Steam name verified. Your perks are ready.</p>
    <button className="btn btn-primary" onClick={() => download("cs2police-practice.cfg", pack.practiceConfig, "text/plain")}>Download practice preset</button>
    <p className="text-sm text-mute">Save the file in <code>game/csgo/cfg</code>. Load a local Practice match and enter <code>exec cs2police-practice</code> in the console. This restarts the practice round.</p>
    <p className="text-sm text-mute">{pack.sessions} saved training results from {pack.from} through {pack.through} (UTC).</p>
    {pack.sessions > 0 ? <button className="btn btn-ghost" onClick={() => download("cs2police-training-" + pack.through + ".csv", pack.trainingCsv, "text/csv")}>Download my training log</button> : <Link className="text-blue-2 underline" href="/training">Complete your first signed-in drill to start your log</Link>}
  </div>;
}
