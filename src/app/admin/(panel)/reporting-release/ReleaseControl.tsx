"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminApi } from "@/components/admin/adminFetch";

export function ReleaseControl({ desired, live, version, configured }: { desired: string; live: string; version: string; configured: boolean }) {
  const { call, dialog } = useAdminApi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [target, select] = useState("");
  const word = target === "previous" ? "REVERT" : "RESTORE";
  const pending = desired !== live;
  return <>
    {pending && <p className="mb-4 text-amber-200">Requested version · {desired}. The live build has not changed yet. Check Render before retrying. This selection persists across builds.</p>}
    <div className="flex flex-wrap gap-3">
      {(pending || live === "corrected") && <button className="btn btn-ghost" onClick={() => select("previous")}>Revert all 17 reporting fixes</button>}
      {(pending || live === "previous") && <button className="btn btn-primary" onClick={() => select("corrected")}>Restore corrected version</button>}
      <button className="btn btn-ghost" onClick={() => router.refresh()}>Refresh status</button>
    </div>
    {target && <form key={target} className="mt-5 max-w-xl space-y-4" onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      const form = e.currentTarget;
      const values = Object.fromEntries(new FormData(form));
      form.reset();
      setBusy(true);
      const r = await call("/api/admin/reporting-release", "POST", { ...values, target, version });
      setMessage(r.ok ? "Render accepted the deployment. Refresh status after the build finishes." : r.error);
      setBusy(false);
      select("");
      router.refresh();
    }}>
      <label className="block">Reason for audit log<input className="input" required minLength={5} maxLength={500} name="reason" /></label>
      {!configured && <label className="block">CS2Police deploy hook from Render → Settings (used once, never stored)
        <input name="hook" type="password" className="input" autoComplete="off" required placeholder="https://api.render.com/deploy/…" />
      </label>}
      <label className="block">Type {word} to deploy the {target} version<input className="input" name="confirmation" required pattern={word} autoComplete="off" /></label>
      <button disabled={busy} className="btn btn-primary">{busy ? "Requesting deployment…" : "Confirm and deploy"}</button>
      <button type="button" disabled={busy} className="btn btn-ghost ms-2" onClick={() => select("")}>Cancel</button>
    </form>}
    {message && <p role="status" className="mt-4">{message}</p>}
    {dialog}
  </>;
}
