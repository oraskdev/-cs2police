"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useAdminApi } from "../adminFetch";

/** Publish control with the explicit human-verification checkbox required for AI-generated drafts. */
export function PublishButton({ id, aiGenerated, blocking, canPublish, republish }: { id: string; aiGenerated: boolean; blocking: string[]; canPublish: boolean; republish: boolean }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cb = useId();
  const reason = !canPublish ? "Requires the content.publish permission." : blocking.length ? "Fix the blocking issues listed above first." : null;
  if (reason) return <span className="inline-flex flex-col gap-1"><button type="button" className="btn btn-primary" disabled title={reason}>{republish ? "Publish again" : "Publish"}</button><span className="text-xs text-dim">{reason}</span></span>;
  return (
    <div className="inline-flex max-w-md flex-col gap-2 align-top">
      {dialog}
      {aiGenerated && (
        <label htmlFor={cb} className="flex items-start gap-2 rounded-lg border border-line-2 bg-ink-2 p-3 text-sm">
          <input id={cb} type="checkbox" className="mt-0.5 shrink-0" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
          <span><strong>I verified this against the source.</strong> This draft was AI-generated; your name and the time are stored with the article.</span>
        </label>
      )}
      <button type="button" className="btn btn-primary self-start" disabled={busy || (aiGenerated && !verified)} onClick={async () => {
        setBusy(true); setErr(null);
        const r = await call(`/api/admin/content/${id}/transition`, "POST", { action: "publish", aiVerified: verified });
        setBusy(false);
        if (!r.ok) return setErr(r.error);
        setVerified(false); router.refresh();
      }}>{busy ? "Publishing…" : republish ? "Publish again" : "Publish"}</button>
      {aiGenerated && !verified && <span className="text-xs text-dim">Tick the verification box to enable publishing.</span>}
      {err && <span role="alert" className="text-sm text-danger">{err}</span>}
    </div>
  );
}
