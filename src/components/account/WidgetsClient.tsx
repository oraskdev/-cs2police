"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { CopyButton } from "@/components/client-ui";

type ApiResult = { ok: boolean; status: number; data: Record<string, unknown> };

async function api(url: string, method: string, payload?: unknown): Promise<ApiResult> {
  try {
    const r = await fetch(url, { method, credentials: "same-origin", headers: payload === undefined ? undefined : { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error. Check your connection and try again." } };
  }
}
const errText = (r: ApiResult, fallback: string) => (typeof r.data.error === "string" ? r.data.error : fallback);

/** A code block with its own copy button. Long lines scroll inside the block, never the page. */
export function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="label !mb-0">{label}</span>
        <CopyButton value={code} />
      </div>
      <pre className="max-w-full overflow-x-auto rounded-[10px] border border-line bg-[#0a121f] p-3 text-sm" tabIndex={0} aria-label={label}><code className="mono whitespace-pre text-[#cfe1ff]">{code}</code></pre>
    </div>
  );
}

/** Live preview on demand, so a page with many widgets does not load many frames. */
export function PreviewFrame({ src, title, height, open = false }: { src: string; title: string; height: number; open?: boolean }) {
  const [show, setShow] = useState(open);
  return (
    <div className="min-w-0">
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={show} onClick={() => setShow((v) => !v)}>{show ? "Hide live preview" : "Show live preview"}</button>
      {show && (
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-ink">
          <iframe src={src} title={title} width="100%" height={height} loading="lazy" allow="clipboard-write" className="block w-full max-w-full" style={{ border: 0 }} />
        </div>
      )}
    </div>
  );
}

export function WidgetCreateForm({ tools, remaining }: { tools: { slug: string; name: string }[]; remaining: number }) {
  const router = useRouter();
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [toolSlug, setToolSlug] = useState(tools[0]?.slug ?? "");
  const [name, setName] = useState("");
  const [siteDomain, setSiteDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) { setMsg({ ok: false, text: "Give the widget a name of at least 2 characters." }); nameRef.current?.focus(); return; }
    setBusy(true); setMsg(null);
    const r = await api("/api/account/widgets", "POST", { toolSlug, name: name.trim(), siteDomain: siteDomain.trim() || null });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: errText(r, "Could not create the widget.") });
    setName(""); setSiteDomain("");
    setMsg({ ok: true, text: `Widget ${String(r.data.publicId ?? "")} created. Its snippet is in the list below.` });
    router.refresh();
  }
  if (remaining <= 0) return <p className="text-sm text-mute">You have reached the limit for widgets on one account. Delete one you no longer use to create another.</p>;
  return (
    <form onSubmit={submit} noValidate className="grid min-w-0 gap-3 md:grid-cols-3">
      <div className="min-w-0">
        <label className="label" htmlFor={`${id}-t`}>Tool</label>
        <select id={`${id}-t`} className="select" value={toolSlug} onChange={(e) => setToolSlug(e.target.value)}>
          {tools.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </div>
      <div className="min-w-0">
        <label className="label" htmlFor={`${id}-n`}>Name (only you see it)</label>
        <input ref={nameRef} id={`${id}-n`} className="input" maxLength={60} value={name} onChange={(e) => { setName(e.target.value); setMsg(null); }} placeholder="Team site sidebar" autoComplete="off" />
      </div>
      <div className="min-w-0">
        <label className="label" htmlFor={`${id}-d`}>Your site’s domain (optional)</label>
        <input id={`${id}-d`} className="input" maxLength={200} value={siteDomain} onChange={(e) => { setSiteDomain(e.target.value); setMsg(null); }} placeholder="example.com" autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode="url" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3 md:col-span-3">
        <button type="submit" className="btn btn-primary" disabled={busy || !toolSlug}>{busy ? "Creating…" : "Create widget"}</button>
        <span aria-live="polite" className="min-w-0 text-sm">{msg && (msg.ok ? <span className="text-ok">{msg.text}</span> : <span role="alert" className="text-danger">{msg.text}</span>)}</span>
      </div>
    </form>
  );
}

export function WidgetEditForm({ publicId, name: initialName, siteDomain: initialDomain }: { publicId: string; name: string; siteDomain: string | null }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [siteDomain, setSiteDomain] = useState(initialDomain ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const r = await api(`/api/account/widgets/${publicId}`, "PATCH", { name: name.trim(), siteDomain: siteDomain.trim() || null });
    setBusy(false);
    if (!r.ok) return setErr(errText(r, "Could not save the change."));
    setOpen(false);
    router.refresh();
  }
  if (!open) return <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Rename</button>;
  return (
    <form onSubmit={submit} noValidate className="w-full min-w-0 rounded-xl border border-line-2 p-3">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0"><label className="label" htmlFor={`${id}-n`}>Name</label><input id={`${id}-n`} className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></div>
        <div className="min-w-0"><label className="label" htmlFor={`${id}-d`}>Domain (optional)</label><input id={`${id}-d`} className="input" maxLength={200} value={siteDomain} onChange={(e) => setSiteDomain(e.target.value)} placeholder="example.com" autoComplete="off" autoCapitalize="none" spellCheck={false} /></div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || name.trim().length < 2}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setOpen(false); setName(initialName); setSiteDomain(initialDomain ?? ""); setErr(null); }}>Cancel</button>
        {err && <span role="alert" className="text-sm text-danger">{err}</span>}
      </div>
    </form>
  );
}

export function ApiKeyCreateForm({ remaining }: { remaining: number }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ key: string; name: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) { setErr("Give the key a name of at least 2 characters."); input.current?.focus(); return; }
    setBusy(true); setErr(null);
    const r = await api("/api/account/api-keys", "POST", { name: name.trim() });
    setBusy(false);
    if (!r.ok || typeof r.data.key !== "string") return setErr(errText(r, "Could not create the key."));
    setCreated({ key: r.data.key, name: name.trim() });
    setName("");
    router.refresh();
  }
  return (
    <div className="min-w-0">
      {created && (
        <div role="status" className="mb-4 min-w-0 rounded-xl border border-[#1f6b3d] bg-[rgba(74,222,128,.07)] p-4">
          <p className="font-semibold text-silver">Key “{created.name}” created. Copy it now.</p>
          <p className="mt-1 text-sm text-[#cdd8ea]">This is the only time the key is shown. We store a one-way hash, so it cannot be displayed again. If you lose it, revoke it and create a new one.</p>
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            <code className="mono min-w-0 max-w-full break-all rounded-lg border border-line bg-[#0a121f] px-3 py-2 text-sm text-[#cfe1ff]">{created.key}</code>
            <CopyButton value={created.key} label="Copy key" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreated(null)}>I have saved it</button>
          </div>
        </div>
      )}
      {remaining <= 0 ? <p className="text-sm text-mute">You have the maximum number of active keys. Revoke one to create another.</p> : (
        <form onSubmit={submit} noValidate>
          <label className="label" htmlFor={id}>Label for this key: where will you use it? (only you see it)</label>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <input ref={input} id={id} className="input min-w-0 sm:max-w-sm" maxLength={60} value={name} onChange={(e) => { setName(e.target.value); setErr(null); }} placeholder="e.g. My team website" autoComplete="off" aria-invalid={!!err} />
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create API key"}</button>
          </div>
          <p className="mt-2 min-h-5 text-sm">{err && <span role="alert" className="text-danger">{err}</span>}</p>
        </form>
      )}
    </div>
  );
}
