"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import { thumb, type StickerDataset } from "./shared";
import { BYMYKEL } from "./versions";
import { DEFAULT_FILTER, buildHaystacks, counts, expand, filterStickers, paginate, type StickerFilter } from "./stickers.logic";

const SLUG = "cs2-sticker-catalog";
const nf = new Intl.NumberFormat("en-US");

export default function StickerCatalog() {
  return <div className="live-tool-list"><StickerCatalogContent /></div>;
}

function StickerCatalogContent() {
  const uid = useId();
  const [data, setData] = useState<StickerDataset | null>(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useState<StickerFilter>(DEFAULT_FILTER);
  const [page, setPage] = useState(1);
  const tracked = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let on = true;
    fetch(`/api/research/stickers?v=${BYMYKEL.commit.slice(0, 8)}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: StickerDataset) => { if (on) setData(d); }).catch(() => on && setFailed(true));
    return () => { on = false; };
  }, []);

  const hay = useMemo(() => (data ? buildHaystacks(data) : []), [data]);
  const results = useMemo(() => (data ? filterStickers(data, hay, f) : []), [data, hay, f]);
  const facet = useMemo(() => (data ? { r: counts(data, 2), t: counts(data, 3), e: counts(data, 5) } : null), [data]);
  const view = paginate(results, page);

  useEffect(() => {
    if (tracked.current || f.q.trim().length < 2 || results.length === 0) return;
    const t = setTimeout(() => { tracked.current = true; track("tool_complete", SLUG); }, 900);
    return () => clearTimeout(t);
  }, [f.q, results.length]);

  const set = (patch: Partial<StickerFilter>) => { setF((x) => ({ ...x, ...patch })); setPage(1); };
  const go = (p: number) => { setPage(p); topRef.current?.scrollIntoView({ block: "start" }); };

  if (failed) return <p role="alert" className="text-danger">The sticker catalogue could not be loaded. Check your connection and reload the page.</p>;
  if (!data || !facet) return <p role="status" className="text-mute">Loading the sticker catalogue (about 0.7 MB, cached after the first visit)…</p>;

  const filtered = f.q !== "" || f.rarity !== -1 || f.type !== -1 || f.tournament !== -1 || f.effect !== -1;
  return (
    <div className="min-w-0" ref={topRef}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0 sm:col-span-2 lg:col-span-3">
          <label className="label" htmlFor={`${uid}-q`}>Search stickers</label>
          <input id={`${uid}-q`} type="search" className="input" placeholder="e.g. s1mple, Katowice 2014, Crown, holo" value={f.q} onChange={(e) => set({ q: e.target.value })} autoComplete="off" spellCheck={false} aria-describedby={`${uid}-count`} />
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-rar`}>Rarity</label>
          <select id={`${uid}-rar`} className="select" value={f.rarity} onChange={(e) => set({ rarity: Number(e.target.value) })}>
            <option value={-1}>All rarities</option>
            {data.rarities.map((r, i) => <option key={r.name} value={i}>{r.name} ({nf.format(facet.r.get(i) ?? 0)})</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-type`}>Type</label>
          <select id={`${uid}-type`} className="select" value={f.type} onChange={(e) => set({ type: Number(e.target.value) })}>
            <option value={-1}>All types</option>
            {data.types.map((t, i) => <option key={t} value={i}>{t} ({nf.format(facet.t.get(i) ?? 0)})</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-eff`}>Finish</label>
          <select id={`${uid}-eff`} className="select" value={f.effect} onChange={(e) => set({ effect: Number(e.target.value) })}>
            <option value={-1}>All finishes</option>
            {data.effects.map((t, i) => <option key={t} value={i}>{t === "Other" ? "Paper / standard" : t} ({nf.format(facet.e.get(i) ?? 0)})</option>)}
          </select>
        </div>
        <div className="min-w-0 sm:col-span-2 lg:col-span-2">
          <label className="label" htmlFor={`${uid}-tour`}>Tournament / event</label>
          <select id={`${uid}-tour`} className="select" value={f.tournament} onChange={(e) => set({ tournament: Number(e.target.value) })}>
            <option value={-1}>Any event (or none)</option>
            {data.tournaments.map((t, i) => <option key={t} value={i}>{t}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-sort`}>Sort</label>
          <select id={`${uid}-sort`} className="select" value={f.sort} onChange={(e) => set({ sort: e.target.value as StickerFilter["sort"] })}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
            <option value="rarity">Rarity (highest first)</option>
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p id={`${uid}-count`} className="text-sm text-dim" aria-live="polite">{nf.format(results.length)} of {nf.format(data.rows.length)} stickers{view.pages > 1 ? ` · page ${view.page} of ${view.pages}` : ""}</p>
        {filtered && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setF(DEFAULT_FILTER); setPage(1); }}>Clear filters</button>}
      </div>

      {results.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line-2 p-4 text-mute" role="status">No sticker matches these filters. Try fewer words or clear a filter.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Sticker results">
          {view.items.map((row) => {
            const s = expand(data, row);
            return (
              <li key={s.defIndex} className="flex min-w-0 flex-col rounded-xl border border-line p-3" style={{ borderTopColor: s.rarityColor, borderTopWidth: 3 }}>
                <div className="flex aspect-[4/3] items-center justify-center">
                  {s.image ? <img src={thumb(s.image, 192) ?? ""} alt={`Sticker | ${s.name}`} loading="lazy" decoding="async" width={128} height={96} className="max-h-full w-auto object-contain" referrerPolicy="no-referrer" />
                    : <span className="text-xs text-dim">No Steam CDN image</span>}
                </div>
                <p className="mt-2 break-words text-sm font-semibold text-silver">{s.name}</p>
                <p className="mt-1 text-xs" style={{ color: s.rarityColor }}>{s.rarity} · {s.type}{s.effect !== "Other" ? ` · ${s.effect}` : ""}</p>
                {(s.tournament || s.source) && <p className="mt-1 break-words text-xs text-dim">{s.tournament ?? s.source}</p>}
                <p className="mono mt-auto pt-1 text-[11px] text-dim">ID {s.defIndex}</p>
              </li>
            );
          })}
        </ul>
      )}

      {view.pages > 1 && (
        <nav className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Sticker result pages">
          <button type="button" className="btn btn-ghost btn-sm" disabled={view.page <= 1} onClick={() => go(view.page - 1)}>Previous</button>
          <span className="text-sm text-dim">Page {view.page} of {view.pages}</span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={view.page >= view.pages} onClick={() => go(view.page + 1)}>Next</button>
        </nav>
      )}
      <p className="mt-4 text-xs text-dim">Data: ByMykel/CSGO-API at commit {data.source.commit.slice(0, 10)}, fetched {data.source.fetchedAt}. Images are served by Valve’s Steam CDN.</p>
    </div>
  );
}
