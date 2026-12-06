"use client";
import { useState } from "react";
import { useAdminApi } from "@/components/admin/adminFetch";

type FileOut = { filename: string; mime: string; content: string };

/**
 * Permissioned file export. Fetches through the admin API hook so the TOTP re-auth prompt works,
 * then saves the returned file locally. `url` must be one of our own /api/admin export endpoints.
 */
export function DownloadButton({ url, label, small = true }: { url: string; label: string; small?: boolean }) {
  const { call, dialog } = useAdminApi();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function go() {
    setBusy(true); setMsg(null);
    const r = await call<FileOut>(`${url}${url.includes("?") ? "&" : "?"}wrap=1`, "GET");
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const blob = new Blob([r.data.content], { type: r.data.mime });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href; a.download = r.data.filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 2000);
    setMsg({ ok: true, text: `Saved ${r.data.filename}` });
  }
  return (
    <span className="inline-block align-top">
      {dialog}
      <button type="button" className={`btn btn-ghost ${small ? "btn-sm" : ""}`} disabled={busy} onClick={() => void go()}>{busy ? "Preparing…" : label}</button>
      {msg && <span role={msg.ok ? "status" : "alert"} className={`mt-1 block text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}
