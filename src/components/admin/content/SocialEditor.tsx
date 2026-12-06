"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";
import { CopyButton } from "@/components/client-ui";

/** Inline editor for one social draft, with a per-channel length counter and copy-to-clipboard for manual posting. */
export function SocialEditor({ id, initial, limit, canEdit, locked }: { id: string; initial: string; limit: number; canEdit: boolean; locked?: string }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const over = text.length > limit;
  const changed = text !== initial;
  const disabledReason = locked ?? (!canEdit ? "Editing requires the content.write permission." : null);
  return (
    <div className="min-w-0">
      {dialog}
      <label className="sr-only" htmlFor={`sd-${id}`}>Post text</label>
      <textarea id={`sd-${id}`} className="textarea text-sm" rows={5} value={text} readOnly={!!disabledReason} aria-invalid={over} aria-describedby={`sd-${id}-h`} onChange={(e) => { setText(e.target.value); setMsg(null); }} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span id={`sd-${id}-h`} className={`mono text-xs ${over ? "text-danger" : "text-dim"}`}>{text.length} / {limit}{over ? " — too long" : ""}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!!disabledReason || busy || !changed || over || !text.trim()} title={disabledReason ?? undefined} onClick={async () => {
          setBusy(true);
          const r = await call(`/api/admin/social/${id}`, "PATCH", { body: text });
          setBusy(false);
          if (!r.ok) return setMsg({ ok: false, text: r.error });
          setMsg({ ok: true, text: "Saved" }); router.refresh();
        }}>{busy ? "Saving…" : "Save text"}</button>
        <CopyButton value={text} label="Copy for manual posting" />
        {disabledReason && <span className="text-xs text-dim">{disabledReason}</span>}
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
