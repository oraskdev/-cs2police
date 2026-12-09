"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";

type Result = { ok: boolean; status: number | null; ms: number; detail: string; at: string };

/** "Test connection": POSTs to the server, which makes one read-only request. Shows ok/status/duration only. */
export function IntegrationTest({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true); setErr(null); setRes(null);
    const r = await call<Result>("/api/admin/integrations/test", "POST", { id });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setRes(r.data);
    router.refresh();
  }

  return (
    <span className="inline-flex max-w-xs flex-col gap-1 align-top">
      {dialog}
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run()} aria-label={`Test connection: ${name}`}>{busy ? "Testing…" : "Test connection"}</button>
      {res && (
        <span role="status" className={`text-xs ${res.ok ? "text-ok" : "text-danger"}`}>
          {res.ok ? "OK" : "Failed"}{res.status !== null ? ` · HTTP ${res.status}` : ""} · {res.ms} ms — {res.detail}
        </span>
      )}
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </span>
  );
}
