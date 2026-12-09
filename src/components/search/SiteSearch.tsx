"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { analyticsQuery, groupHits, searchDocs } from "@/lib/search/fuzzy";
import type { SearchDoc, SearchIndex } from "@/lib/search/types";
import { track } from "../client-ui";
import { useT } from "@/i18n/client";

/* ---------- index loading (once per page load, HTTP-cached) ---------- */

let indexPromise: Promise<SearchIndex> | null = null;
export function loadSearchIndex(): Promise<SearchIndex> {
  if (!indexPromise) {
    indexPromise = fetch("/search-index.json")
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<SearchIndex>; })
      .catch((e) => { indexPromise = null; throw e; });
  }
  return indexPromise;
}

/* ---------- recent searches (this browser only) ---------- */

export const LS_RECENT_SEARCHES = "cs2p:recentSearches";
const RECENT_MAX = 8;
function readRecent(): string[] {
  try { const v = JSON.parse(localStorage.getItem(LS_RECENT_SEARCHES) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : []; } catch { return []; }
}
function saveRecent(q: string): string[] {
  const t = q.trim().slice(0, 80);
  if (!t) return readRecent();
  const next = [t, ...readRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, RECENT_MAX);
  try { localStorage.setItem(LS_RECENT_SEARCHES, JSON.stringify(next)); } catch {}
  return next;
}

/** Aggregate, first-party search analytics: normalised query text and result count only. */
export function trackSearch(q: string, results: number) {
  const term = analyticsQuery(q);
  if (term.length < 2) return;
  track("site_search", undefined, { q: term, results, noResults: results === 0 });
}

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};

type Opt = { key: string; kind: "doc"; doc: SearchDoc } | { key: string; kind: "recent"; q: string };
type Section = { id: string; label: string; opts: Opt[] };

/** One result row. `icon` is an optional slot (e.g. a per-tool icon) rendered before the title. */
export function SearchResultRow({ doc, icon, active }: { doc: SearchDoc; icon?: ReactNode; active?: boolean }) {
  return (
    <span className="flex min-w-0 items-start gap-3">
      {icon && <span className="mt-0.5 shrink-0" aria-hidden="true">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold ${active ? "text-blue-2" : "text-silver"}`}>{doc.title}</span>
        {doc.desc && <span className="block truncate text-sm text-mute">{doc.desc}</span>}
      </span>
    </span>
  );
}

/**
 * Header search button + universal search dialog. Opens with the button, Ctrl+K / Cmd+K, or "/" from anywhere.
 * Without JavaScript the /search page does the same job.
 */
export function SiteSearch({ renderIcon }: { renderIcon?: (doc: SearchDoc) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState<SearchIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [mac, setMac] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const lastTracked = useRef("");
  const router = useRouter();
  const path = usePathname();
  const uid = useId().replace(/:/g, "");
  const t = useT();
  const listId = `ss-list-${uid}`;
  const optId = (i: number) => `ss-opt-${uid}-${i}`;

  const prefetch = useCallback(() => { loadSearchIndex().then(setIdx, () => {}); }, []);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) { e.preventDefault(); setOpen((o) => !o); return; }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) { e.preventDefault(); setOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => { setOpen(false); }, [path]);

  useEffect(() => {
    if (!open) return;
    restore.current = document.activeElement as HTMLElement | null;
    setQ("");
    setRecent(readRecent());
    setFailed(false);
    loadSearchIndex().then(setIdx, () => setFailed(true));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    input.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      const el = restore.current;
      if (el && document.contains(el)) el.focus();
    };
  }, [open]);

  const labels = useMemo(() => Object.fromEntries((idx?.groups ?? []).map((g) => [g.type, g.label])), [idx]);
  const hits = useMemo(() => (idx && q.trim() ? searchDocs(idx.docs, q, 60) : []), [idx, q]);

  const sections: Section[] = useMemo(() => {
    if (!idx) return [];
    if (q.trim()) return groupHits(hits, labels, 5).map((g) => ({ id: g.type, label: g.label, opts: g.hits.map((h) => ({ key: h.doc.id, kind: "doc" as const, doc: h.doc })) }));
    const byId = new Map(idx.docs.map((d) => [d.id, d]));
    const out: Section[] = [];
    if (recent.length) out.push({ id: "recent", label: t("search.recent", "Recent searches"), opts: recent.map((r) => ({ key: `recent:${r}`, kind: "recent" as const, q: r })) });
    const sug = idx.suggested.map((id) => byId.get(id)).filter((d): d is SearchDoc => !!d);
    if (sug.length) out.push({ id: "suggested", label: t("search.suggested", "Suggested"), opts: sug.map((d) => ({ key: d.id, kind: "doc" as const, doc: d })) });
    return out;
  }, [idx, q, hits, labels, recent, t]);
  const flat = useMemo(() => sections.flatMap((s) => s.opts), [sections]);

  useEffect(() => { setActive(q.trim() ? 0 : -1); }, [q]);
  useEffect(() => {
    if (active >= 0) document.getElementById(`ss-opt-${uid}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, uid]);

  const sendTrack = useCallback((query: string, n: number) => {
    const term = analyticsQuery(query);
    if (term.length < 2 || term === lastTracked.current) return;
    lastTracked.current = term;
    trackSearch(term, n);
  }, []);

  // Debounced: only queries the visitor paused on are counted.
  useEffect(() => {
    if (!open || !idx || analyticsQuery(q).length < 2) return;
    const t = window.setTimeout(() => sendTrack(q, hits.length), 1200);
    return () => window.clearTimeout(t);
  }, [open, idx, q, hits.length, sendTrack]);

  const close = () => setOpen(false);
  const go = (url: string) => { setOpen(false); router.push(url); };
  const choose = (o: Opt | undefined) => {
    if (!o) { if (q.trim()) { setRecent(saveRecent(q)); sendTrack(q, hits.length); go(`/search?q=${encodeURIComponent(q.trim())}`); } return; }
    if (o.kind === "recent") { setQ(o.q); input.current?.focus(); return; }
    if (q.trim()) { setRecent(saveRecent(q)); sendTrack(q, hits.length); }
    go(o.doc.url);
  };

  const onInputKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (flat.length) setActive((a) => (a + 1) % flat.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (flat.length) setActive((a) => (a <= 0 ? flat.length - 1 : a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(active >= 0 ? flat[active] : undefined); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  };

  // Focus trap: Tab and Shift+Tab cycle inside the dialog.
  const onDialogKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab" || !dialog.current) return;
    const f = [...dialog.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const clearRecent = () => {
    try { localStorage.removeItem(LS_RECENT_SEARCHES); } catch {}
    setRecent([]);
    input.current?.focus();
  };

  let n = -1;
  const showEmptyHint = !!idx && !!q.trim() && hits.length === 0;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} onMouseEnter={prefetch} onFocus={prefetch} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K /" className="btn btn-ghost btn-sm !min-h-11 !px-3" data-testid="site-search-button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only sm:not-sr-only">{t("search.button", "Search")}</span>
        <kbd aria-hidden="true" className="mono hidden rounded border border-line-2 px-1.5 text-[.7rem] text-dim xl:inline">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-[rgba(5,9,16,.74)] p-3 pt-[7vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`ss-title-${uid}`} onKeyDown={onDialogKey} className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line-2 bg-ink-2 shadow-2xl">
            <h2 id={`ss-title-${uid}`} className="sr-only">{t("search.title", "Search CS2Police")}</h2>
            <form role="search" action="/search" method="get" onSubmit={(e) => e.preventDefault()} className="flex items-center gap-2 border-b border-line p-3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="ml-1 shrink-0 text-dim"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <label htmlFor={`ss-in-${uid}`} className="sr-only">{t("search.label", "Search tools, maps, guides and commands")}</label>
              <input
                ref={input} id={`ss-in-${uid}`} name="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onInputKey}
                role="combobox" aria-expanded={flat.length > 0} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={active >= 0 && flat[active] ? optId(active) : undefined}
                placeholder={t("search.placeholder", "Search tools, maps, callouts, guides, commands…")} autoComplete="off" spellCheck={false} maxLength={100}
                className="min-h-11 w-full flex-1 bg-transparent text-base text-silver outline-none placeholder:text-dim"
              />
              <button type="button" onClick={close} className="btn btn-ghost btn-sm shrink-0">{t("search.close", "Close")}<span className="sr-only">{t("search.closeSr", " search")}</span></button>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {failed && <p className="p-4 text-sm text-mute">Search could not load right now. <Link className="text-blue-2 underline" href={`/search?q=${encodeURIComponent(q)}`}>Open the search page</Link> instead.</p>}
              {!idx && !failed && <p className="p-4 text-sm text-mute" role="status">{t("search.loading", "Loading search…")}</p>}
              <div id={listId} role="listbox" aria-label={t("search.results", "Search results")}>
                {sections.map((s) => (
                  <div key={s.id} role="group" aria-labelledby={`ss-g-${uid}-${s.id}`} className="mb-2">
                    <div id={`ss-g-${uid}-${s.id}`} className="eyebrow px-3 pb-1 pt-2 !text-[.65rem] !text-dim">{s.label}</div>
                    {s.opts.map((o) => {
                      const i = ++n;
                      const on = i === active;
                      return (
                        <div key={o.key} id={optId(i)} role="option" aria-selected={on} onMouseMove={() => { if (active !== i) setActive(i); }} onClick={() => choose(o)}
                          className={`cursor-pointer rounded-lg px-3 py-2 ${on ? "bg-[rgba(66,141,255,.16)] outline outline-1 outline-blue" : "hover:bg-[rgba(66,141,255,.08)]"}`}>
                          {o.kind === "doc" ? <SearchResultRow doc={o.doc} icon={renderIcon?.(o.doc)} active={on} /> : (
                            <span className="flex items-center gap-2 text-silver"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="text-dim"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>{o.q}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              {showEmptyHint && (
                <div className="p-4 text-sm text-mute" role="status">
                  No results for “{q.trim()}”. Try a shorter or different word, such as “crosshair”, “VAC” or a map name, or browse <Link className="text-blue-2 underline" href="/tools">all tools</Link>.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-dim">
              <span aria-hidden="true"><kbd className="mono">↑</kbd> <kbd className="mono">↓</kbd> move · <kbd className="mono">Enter</kbd> open · <kbd className="mono">Esc</kbd> close</span>
              <span className="flex flex-wrap items-center gap-3">
                {!q.trim() && recent.length > 0 && <button type="button" onClick={clearRecent} className="font-semibold text-blue-2 hover:underline">{t("search.clearRecent", "Clear recent searches")}</button>}
                {q.trim() && <Link href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={() => setOpen(false)} className="font-semibold text-blue-2 hover:underline">{t("search.all", "All results")}</Link>}
                <Link href="/favorites" rel="nofollow" onClick={() => setOpen(false)} className="font-semibold text-blue-2 hover:underline">{t("search.favorites", "Your favorites")}</Link>
              </span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
