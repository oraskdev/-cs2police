"use client";
import { useEffect, useState } from "react";

type RecordView = {
  fixture: string; reference: string; state: string; issuedAt: string; expiresAt: string;
  consumedAt: string | null; revokedAt: string | null; submissionResult: string; providerReceipt: null;
  externalSubmission: false; consent: { version: string; reason: string };
};
export function ReportingPilot() {
  const [records, setRecords] = useState<RecordView[]>([]);
  const [fixture, setFixture] = useState("fixture-a");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/admin/reporting-pilot", { cache: "no-store" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Could not load sandbox."); if (live) setRecords(j.records); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, []);
  const current = records.find((r) => r.fixture === fixture);
  async function act(action: "issue" | "simulate" | "revoke") {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await fetch("/api/admin/reporting-pilot", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fixture, action, accepted, ...(action !== "issue" && current ? { reference: current.reference } : {}) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Action failed.");
      setRecords((prev) => [...prev.filter((p) => p.fixture !== fixture), j.record]);
      setAccepted(false);
      setNotice(action === "simulate" ? "Local test completed. No report was submitted to Steam or Valve." : action === "revoke" ? "Test consent revoked." : "Test consent issued for five minutes.");
    } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <label className="block">Synthetic case
      <select className="select mt-1" value={fixture} disabled={busy} onChange={(e) => { setFixture(e.target.value); setAccepted(false); setNotice(""); setError(""); }}>
        {["fixture-a", "fixture-b", "fixture-c"].map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
    </label>
    <label className="flex items-start gap-2 rounded-xl border border-line p-3">
      <input type="checkbox" checked={accepted} disabled={busy} onChange={(e) => setAccepted(e.target.checked)} />
      I authorize this synthetic, local reporting test only. I understand no external report will be made.
    </label>
    <div className="flex flex-wrap gap-2">
      <button className="btn btn-primary" disabled={busy || !accepted || current?.state === "CONSUMED"} onClick={() => act("issue")}>Issue test consent</button>
      <button className="btn btn-ghost" disabled={busy || current?.state !== "ISSUED"} onClick={() => act("simulate")}>Simulate once</button>
      <button className="btn btn-ghost" disabled={busy || current?.state !== "ISSUED"} onClick={() => act("revoke")}>Revoke consent</button>
    </div>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {current && <dl className="space-y-2 rounded-xl border border-line p-4 break-all">
      <dt>Authorization reference</dt><dd>{current.reference}</dd>
      <dt>State</dt><dd>{current.state}</dd>
      <dt>Policy</dt><dd>{current.consent.version}</dd>
      <dt>Expires</dt><dd>{new Date(current.expiresAt).toLocaleString()}</dd>
      <dt>Submission result</dt><dd>{current.submissionResult}</dd>
      <dt>Provider receipt</dt><dd>None — simulation only</dd>
    </dl>}
  </div>;
}
