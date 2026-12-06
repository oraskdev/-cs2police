"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAdminApi } from "../adminFetch";

export type EditorValue = {
  type: string; title: string; slug: string; locale: string; description: string; body: string; category: string;
  sourceUrl: string; sourceName: string; sourcePublishedAt: string; canonicalOverride: string; noindex: boolean; scheduledFor: string;
};

type Props = {
  id?: string;
  initial: EditorValue;
  status: string;
  origin: string;
  locales: { code: string; enabled: boolean }[];
  canWrite: boolean;
  rules: { descMin: number; descMax: number; minWords: number };
};

const words = (t: string) => t.replace(/[#*`>\-|]/g, " ").split(/\s+/).filter(Boolean).length;
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "") || "update";
/** datetime-local fields are entered and stored as UTC. */
const utc = (s: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? `${s}:00Z` : s);
const pathFor = (type: string, slug: string) => (type === "NEWS" ? `/news/${slug}` : type === "GUIDE" ? `/guides/${slug}` : `/${slug}`);

function Meter({ len, min, max, unit = "characters" }: { len: number; min: number; max: number; unit?: string }) {
  const state = len < min ? "short" : len > max ? "long" : "ok";
  return <span className={`text-xs ${state === "ok" ? "text-ok" : "text-warn"}`}>{len} {unit} — {state === "ok" ? "within" : state === "short" ? "below" : "above"} the {min}–{max} target</span>;
}

/** Content editor: fields, live sanitised markdown preview (rendered by the server), and a search-snippet preview. */
export function ContentEditor({ id, initial, status, origin, locales, canWrite, rules }: Props) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [v, setV] = useState<EditorValue>(initial);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [html, setHtml] = useState<string>("");
  const [previewErr, setPreviewErr] = useState(false);
  const [dirty, setDirty] = useState(false);
  const seq = useRef(0);
  const published = status === "PUBLISHED";
  const set = <K extends keyof EditorValue>(k: K, val: EditorValue[K]) => { setV((p) => ({ ...p, [k]: val })); setDirty(true); setMsg(null); };

  useEffect(() => {
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/admin/content/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: v.body }) });
        if (!r.ok) throw new Error();
        const j = (await r.json()) as { html: string };
        if (my === seq.current) { setHtml(j.html); setPreviewErr(false); }
      } catch { if (my === seq.current) setPreviewErr(true); }
    }, 400);
    return () => clearTimeout(t);
  }, [v.body]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const slug = v.slug.trim() ? slugify(v.slug) : slugify(v.title || "untitled");
  const canonical = v.canonicalOverride.trim() || `${origin}${pathFor(v.type, slug)}`;
  const wc = useMemo(() => words(v.body), [v.body]);
  const localeEnabled = locales.find((l) => l.code === v.locale)?.enabled ?? false;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await call<{ id: string; version: number }>(id ? `/api/admin/content/${id}` : "/api/admin/content", id ? "PATCH" : "POST", { ...v, sourcePublishedAt: utc(v.sourcePublishedAt), scheduledFor: utc(v.scheduledFor), note });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setDirty(false); setNote("");
    setMsg({ ok: true, text: `Saved as version ${r.data.version}.` });
    if (!id) router.push(`/admin/content/${r.data.id}`); else router.refresh();
  }

  const ro = !canWrite;
  return (
    <form onSubmit={save} className="grid gap-4">
      {dialog}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="panel min-w-0 p-4 md:p-5" aria-labelledby="ed-main">
          <h2 id="ed-main" className="display mb-3 text-lg font-semibold">Content</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="ed-type">Type</label><select id="ed-type" className="select" value={v.type} disabled={ro} onChange={(e) => set("type", e.target.value)}><option value="NEWS">News</option><option value="GUIDE">Guide</option><option value="PAGE">Page</option></select></div>
            <div><label className="label" htmlFor="ed-locale">Locale</label><select id="ed-locale" className="select" value={v.locale} disabled={ro} aria-describedby="ed-locale-h" onChange={(e) => set("locale", e.target.value)}>{locales.map((l) => <option key={l.code} value={l.code}>{l.code}{l.enabled ? "" : " (not enabled)"}</option>)}</select></div>
            <div><label className="label" htmlFor="ed-cat">Category</label><input id="ed-cat" className="input" value={v.category} maxLength={60} readOnly={ro} onChange={(e) => set("category", e.target.value)} placeholder="e.g. patch-notes" /></div>
          </div>
          <p id="ed-locale-h" className="hint">{localeEnabled ? "This locale is enabled for indexing." : "This locale is not enabled: the item is never indexed or added to sitemaps until the locale is enabled in Settings."}</p>
          <div className="mt-3"><label className="label" htmlFor="ed-title">Title</label><input id="ed-title" className="input" value={v.title} maxLength={110} required readOnly={ro} onChange={(e) => set("title", e.target.value)} /><p className="hint"><Meter len={v.title.trim().length} min={30} max={60} /></p></div>
          <div className="mt-3"><label className="label" htmlFor="ed-slug">Slug</label><input id="ed-slug" className="input mono" value={v.slug} maxLength={90} readOnly={ro} onChange={(e) => set("slug", e.target.value)} placeholder="Generated from the title when empty" aria-describedby="ed-slug-h" /><p id="ed-slug-h" className="hint">Saved as <span className="mono text-silver">{slug}</span>.{published ? " Changing the slug of a published item breaks its URL — add a redirect." : ""}</p></div>
          <div className="mt-3"><label className="label" htmlFor="ed-desc">Meta description</label><textarea id="ed-desc" className="textarea" rows={3} value={v.description} maxLength={300} readOnly={ro} onChange={(e) => set("description", e.target.value)} /><p className="hint"><Meter len={v.description.trim().length} min={rules.descMin} max={rules.descMax} /> (required to publish)</p></div>
          <div className="mt-3">
            <label className="label" htmlFor="ed-body">Body (Markdown)</label>
            <textarea id="ed-body" className="textarea mono text-sm" rows={22} value={v.body} readOnly={ro} spellCheck onChange={(e) => set("body", e.target.value)} aria-describedby="ed-body-h" />
            <p id="ed-body-h" className="hint"><span className={wc >= rules.minWords ? "text-ok" : "text-warn"}>{wc} words — {wc >= rules.minWords ? "meets" : "below"} the {rules.minWords}-word minimum to publish</span>. Use ## and ### headings (no H1), lists, tables and `code`. Raw HTML is stripped.</p>
          </div>
        </section>

        <div className="grid min-w-0 content-start gap-4">
          <section className="panel p-4 md:p-5" aria-labelledby="ed-prev">
            <h2 id="ed-prev" className="display mb-3 text-lg font-semibold">Live preview</h2>
            {previewErr && <p role="alert" className="mb-2 text-sm text-danger">Preview could not be rendered. Your text is unaffected.</p>}
            <div className="max-h-[32rem] overflow-y-auto rounded-xl border border-line bg-ink p-4" aria-live="off">
              <p className="display text-2xl font-bold">{v.title || "Untitled"}</p>
              {/* HTML comes from our own renderMarkdown(), which sanitises it server-side. */}
              {html ? <div className="prose-cs" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="mt-3 text-sm text-mute">{v.body.trim() ? "Rendering…" : "Nothing to preview yet."}</p>}
            </div>
          </section>

          <section className="panel p-4 md:p-5" aria-labelledby="ed-seo">
            <h2 id="ed-seo" className="display mb-3 text-lg font-semibold">Search snippet preview</h2>
            <div className="rounded-xl border border-line bg-[#0c1524] p-4">
              <p className="mono break-all text-xs text-mute">{canonical}</p>
              <p className="mt-1 break-words text-lg leading-snug text-blue-2">{(v.title || "Untitled").slice(0, 60)}{v.title.length > 60 ? "…" : ""} | CS2Police</p>
              <p className="mt-1 break-words text-sm text-[#cdd8ea]">{v.description ? `${v.description.slice(0, 160)}${v.description.length > 160 ? "…" : ""}` : <span className="text-dim">No description — search engines will pick their own text.</span>}</p>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-dim">
              <li>Title: <Meter len={v.title.trim().length} min={30} max={60} /></li>
              <li>Description: <Meter len={v.description.trim().length} min={110} max={165} /></li>
              <li>Canonical: <span className="mono break-all text-mute">{canonical}</span>{v.canonicalOverride.trim() ? " (override)" : ""}</li>
              <li>Indexing: {v.noindex ? <span className="text-warn">noindex is on — search engines are told not to index this item</span> : localeEnabled ? "indexable once published" : <span className="text-warn">not indexable — locale not enabled</span>}</li>
            </ul>
            <p className="mt-2 text-xs text-dim">An approximation of a result snippet; search engines may rewrite titles and descriptions.</p>
          </section>
        </div>
      </div>

      <section className="panel p-4 md:p-5" aria-labelledby="ed-meta">
        <h2 id="ed-meta" className="display mb-3 text-lg font-semibold">Source, indexing & schedule</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div><label className="label" htmlFor="ed-surl">Source URL{v.type === "NEWS" ? " (required for news)" : ""}</label><input id="ed-surl" className="input" type="url" value={v.sourceUrl} maxLength={500} readOnly={ro} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="https://…" /></div>
          <div><label className="label" htmlFor="ed-sname">Source name{v.type === "NEWS" ? " (required for news)" : ""}</label><input id="ed-sname" className="input" value={v.sourceName} maxLength={120} readOnly={ro} onChange={(e) => set("sourceName", e.target.value)} /></div>
          <div><label className="label" htmlFor="ed-sdate">Source published (UTC){v.type === "NEWS" ? " (required for news)" : ""}</label><input id="ed-sdate" className="input" type="datetime-local" value={v.sourcePublishedAt} readOnly={ro} onChange={(e) => set("sourcePublishedAt", e.target.value)} /></div>
          <div><label className="label" htmlFor="ed-canon">Canonical override</label><input id="ed-canon" className="input" type="url" value={v.canonicalOverride} maxLength={500} readOnly={ro} onChange={(e) => set("canonicalOverride", e.target.value)} placeholder="Leave empty for the default URL" /></div>
          <div><label className="label" htmlFor="ed-sched">Planned publication (UTC)</label><input id="ed-sched" className="input" type="datetime-local" value={v.scheduledFor} readOnly={ro} aria-describedby="ed-sched-h" onChange={(e) => set("scheduledFor", e.target.value)} /><p id="ed-sched-h" className="hint">Planning date for the editorial calendar. Nothing is published automatically — publish manually.</p></div>
          <div className="flex items-start pt-7"><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={v.noindex} disabled={ro} onChange={(e) => set("noindex", e.target.checked)} />noindex (keep out of search engines)</label></div>
        </div>
      </section>

      <section className="panel p-4 md:p-5" aria-labelledby="ed-save">
        <h2 id="ed-save" className="display mb-3 text-lg font-semibold">Save</h2>
        {canWrite ? (
          <>
            <div className="max-w-2xl">
              <label className="label" htmlFor="ed-note">{published ? "Correction note (required — shown in the version history)" : "Version note (optional)"}</label>
              <input id="ed-note" className="input" value={note} maxLength={500} required={published} minLength={published ? 5 : undefined} onChange={(e) => setNote(e.target.value)} placeholder={published ? "What was corrected and why?" : "What changed?"} />
              {published && <p className="hint">This item is live. Every edit is recorded as a correction with your note.</p>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button className="btn btn-primary" disabled={busy || (published && note.trim().length < 5)}>{busy ? "Saving…" : id ? "Save new version" : "Create draft"}</button>
              {dirty && <span className="text-xs text-warn">Unsaved changes</span>}
              {msg && <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
            </div>
          </>
        ) : (
          <p className="text-sm text-mute"><button type="button" className="btn btn-primary mr-3" disabled>Save</button>Read-only: saving requires the content.write permission.</p>
        )}
      </section>
    </form>
  );
}
