"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";

/** Manual title/description change. The server runs the same quality gate as for AI suggestions. */
export function SeoChangeForm({ paths }: { paths: { path: string; title: string | null; description: string | null }[] }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [path, setPath] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const cur = paths.find((p) => p.path === path);

  async function submit(apply: boolean) {
    setBusy(true); setMsg(null);
    const r = await call<{ message?: string }>("/api/admin/seo/changes", "POST", { op: "propose", path, title, description, apply });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: r.data.message ?? "Saved." });
    setTitle(""); setDescription("");
    router.refresh();
  }

  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      {dialog}
      <label className="grid gap-1 text-sm">
        <span className="text-dim">Page</span>
        <input className="input mono" list="seo-change-paths" value={path} onChange={(e) => { setPath(e.target.value); const c = paths.find((p) => p.path === e.target.value); if (c) { setTitle(c.title?.replace(/\s*\|\s*CS2Police\s*$/i, "") ?? ""); setDescription(c.description ?? ""); } }} placeholder="/vac-ban-checker" required />
        <datalist id="seo-change-paths">{paths.map((p) => <option key={p.path} value={p.path} />)}</datalist>
      </label>
      {cur && <p className="text-xs text-dim">Live now: <span className="text-mute">{cur.title ?? "—"}</span></p>}
      <label className="grid gap-1 text-sm">
        <span className="flex justify-between text-dim"><span>Title (shown as is, without the “| CS2Police” suffix)</span><span className={title.length < 25 || title.length > 62 ? "text-warn" : ""}>{title.length}/25–62</span></span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="flex justify-between text-dim"><span>Meta description</span><span className={description.length < 90 || description.length > 160 ? "text-warn" : ""}>{description.length}/90–160</span></span>
        <textarea className="textarea min-h-20" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} required />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>Save as proposal</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void submit(true)}>Check and apply</button>
      </div>
      <p aria-live="polite" className={`text-sm ${msg ? (msg.ok ? "text-silver" : "text-danger") : ""}`}>{msg?.text}</p>
    </form>
  );
}
