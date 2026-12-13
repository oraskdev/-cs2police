"use client";

import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { useLocale } from "@/i18n/client";
import { localizedPath } from "@/i18n/pages";
import { CATALOG_COPY } from "@/i18n/catalog";
import { track } from "@/components/client-ui";
import { decodeImage, thumb, WEARS, type StickerDataset, type StickerRow } from "../research/shared";
import { BYMYKEL } from "../research/versions";
import { canDecorate, clamp, imageOf, inspect, market, matchName, sliderMax, wearIndex, wearPoint, type Finish } from "./model";
import { viewerCopy } from "./copy";
import styles from "./viewer.module.css";

const version = BYMYKEL.commit.slice(0, 8);
const favorites = ["ak-47-vulcan","karambit-doppler","awp-dragon-lore","m4a1-s-printstream","sport-gloves-vice","ak-47-redline"];
const grades = ["FN","MW","FT","WW","BS"];
type Sticker = { row: StickerRow; x: number; y: number };
type Shot = { compact: boolean; image: string; label: string; stickers: Sticker[] };

function Art({ code, alt, size }: { code: string; alt: string; size: number }) {
  const [attempt, retry] = useState(0);
  const copy = CATALOG_COPY[useLocale()];
  const url = decodeImage(code);
  if (!url || attempt > 2) return <span className="text-xs text-mute">{copy.noImage}</span>;
  const src = attempt === 0 ? thumb(url, size)! : attempt === 1 ? url : url.replace("community.akamai.", "community.cloudflare.");
  return <img draggable={false} alt={alt} src={src} referrerPolicy="no-referrer" onError={() => retry(n => n + 1)} />;
}

function Scene({ shot, zoom, move }: { shot: Shot; zoom: number; move?: (i: number, x: number, y: number) => void }) {
  function drag(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.parentElement!.getBoundingClientRect();
    move?.(i, 100 * (e.clientX - rect.left) / rect.width, 100 * (e.clientY - rect.top) / rect.height);
  }
  return <div className={styles.scene} data-compact={shot.compact} style={{ transform: `scale(${zoom})` }}>
    <Art key={shot.image} code={shot.image} alt={shot.label} size={960} />
    {shot.stickers.map((s,i) => <button key={i} type="button" className={styles.decal} disabled={!move}
      style={{ left: s.x + "%", top: s.y + "%" }} aria-label={s.row[1] + " " + (i+1)}
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => drag(e,i)}
      onKeyDown={e => {
        const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
        const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
        if (dx || dy) { e.preventDefault(); move?.(i,s.x+dx,s.y+dy); }
      }}><Art key={s.row[0]} code={s.row[7]} alt={s.row[1]} size={128} /></button>)}
  </div>;
}

async function loadList<T,>(path: string, signal: AbortSignal): Promise<T> {
  const res = await fetch("/api/research/" + path + "?v=" + version, { signal });
  if (!res.ok) throw Error("Catalog");
  return res.json();
}

export default function SkinViewer() {
  const locale = useLocale();
  const c = viewerCopy[locale], t = CATALOG_COPY[locale];
  const [items, setItems] = useState<Finish[]>([]);
  const [failure, setFailure] = useState(false);
  const [query, search] = useState("");
  const [selected, select] = useState("");
  const [index, phase] = useState(0);
  const [wear, setWear] = useState(0);
  const [floatDraft, editFloat] = useState<string | null>(null);
  const [seed, setSeed] = useState("1");
  const [zoom, magnify] = useState(1);
  const [pinned, pin] = useState<Shot | null>(null);
  const [divider, split] = useState(50);
  const [stickers, change] = useState<Sticker[]>([]);
  const [palette, open] = useState(false);
  const [page, setPage] = useState(0);
  const [stickerQuery, find] = useState("");
  const [stickerList, list] = useState<StickerRow[] | null>(null);
  const [stickerError, setStickerError] = useState(false);
  const [copied, copiedLink] = useState("");
  const [manual, showLink] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadList<Finish[]>("skin-viewer",controller.signal).then(data => {
      const params = new URLSearchParams(location.hash.slice(1));
      const slug = params.get("skin");
      const first = data.find(x => x.slug === slug) ?? data.find(x => x.slug === favorites[0]) ?? data[0];
      if (!first) throw Error("Empty");
      setItems(data); select(first.slug); setWear(first.min);
      if (params.has("sticker") && canDecorate(first)) open(true);
    }).catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!palette || stickerList) return;
    const controller = new AbortController();
    loadList<StickerDataset>("stickers",controller.signal).then(d => {
      if (controller.signal.aborted) return;
      const rows = d.rows.filter(x => !!x[7]);
      list(rows);
      const id = new URLSearchParams(location.hash.slice(1)).get("sticker");
      const row = rows.find(x => String(x[0])===id);
      if (row) { change([{row,x:44,y:46}]); find(row[1]); }
    }).catch(() => {
      if (!controller.signal.aborted) setStickerError(true);
    });
    return () => controller.abort();
  }, [palette, stickerList]);
  const item = items.find(x => x.slug === selected);
  const matches = useMemo(() => query.trim() ? items.filter(x => matchName(x.name,query)) :
    favorites.flatMap(s => items.filter(x => x.slug === s)), [items,query]);
  const choices = useMemo(() => stickerList?.filter(row => matchName(row[1], stickerQuery)), [stickerList,stickerQuery]);
  if (failure) return <p role="alert">{t.unloaded} <button className="btn btn-ghost" onClick={() => location.reload()}>↻ {c.reset}</button></p>;
  if (!item) return <div className={styles.loading} aria-busy="true">{c.title} …</div>;
  const variant = item.variants[index];
  const grade = wearIndex(wear);
  const showName = (i: number) => item.variants[i].phase || "#" + item.variants[i].paint;
  const shot: Shot = {compact: !["Rifles","SMGs","Heavy"].includes(item.category), image: imageOf(variant,wear), label: [item.name, variant.phase, item.max ? grades[grade] : ""].filter(Boolean).join(" · "), stickers};
  const url = inspect(item,variant,wear,Number(seed),stickers.map(x => x.row[0]));
  function choose(x: Finish) {
    select(x.slug); phase(0); setWear(x.min); editFloat(null); setSeed("1"); if (!canDecorate(x)) change([]); open(false); magnify(1);
    history.replaceState(history.state,"","#skin=" + x.slug);
  }
  function move(i: number,x: number,y: number) {
    change(prev => prev.map((s,n) => i === n ? {...s,x:clamp(x,5,95),y:clamp(y,5,95)} : s));
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); copiedLink(url); }
    catch { showLink(url); }
  }
  return <div className={styles.studio}>
    <div className={styles.browser}>
      <label className="label" htmlFor="finish-search">{t.search} · {items.length.toLocaleString(locale)} {t.skins}</label>
      <input type="search" id="finish-search" maxLength={72} className="input w-full" placeholder="AK-47 | Vulcan" value={query} onChange={e => search(e.target.value)} />
      {query.trim() && matches.length > 6 && <select className="select mt-2 w-full" value="" aria-label={t.all} onChange={e => { const x=matches.find(x => x.slug === e.target.value); if (x) choose(x); }}>
        <option value="">{t.all} ({matches.length})</option>{matches.map(x => <option value={x.slug} key={x.slug}>{x.name}</option>)}
      </select>}
      <div className={styles.tiles}>
        {!matches.length && <p role="status">{t.noMatch}</p>}
        {matches.slice(0,6).map(x => <button key={x.slug} aria-pressed={item.slug===x.slug} onClick={() => choose(x)}>
          <Art code={x.variants[0].images[0]} size={160} alt="" /><span>{x.name}</span></button>)}
      </div>
    </div>
    <div className="min-w-0">
      <div className={styles.stage} dir="ltr">
        <div className={styles.layer}><Scene shot={shot} zoom={zoom} move={pinned ? undefined : move} /></div>
        {pinned && <>
          <div className={styles.layer} style={{clipPath:`inset(0 ${100-divider}% 0 0)`}}><Scene shot={pinned} zoom={zoom} /></div>
          <div className={styles.line} style={{left: divider+"%"}} />
          <input type="range" className={styles.split} min={0} max={100} value={divider} aria-label={c.compare} onChange={e => split(+e.target.value)} />
        </>}
        <div className={styles.caption}>{pinned && <span>A · {pinned.label}</span>}<span>{pinned && "B · "}{shot.label}</span></div>
        <div className={styles.zoom}>
          <button aria-label="−" disabled={zoom<=1} onClick={() => magnify(zoom-.25)}>−</button>
          <button onClick={() => magnify(1)}>{zoom*100}%</button>
          <button aria-label="+" disabled={zoom>=2.5} onClick={() => magnify(zoom+.25)}>+</button>
        </div>
      </div>
      <div className={styles.actions}>
        <button className="btn btn-ghost btn-sm" aria-pressed={!!pinned} onClick={() => {pin(pinned ? null : shot);split(50);open(false);}}>{pinned ? "× " : "A / B · "}{c.compare}</button>
        <button className="btn btn-ghost btn-sm" onClick={() => {choose(item);change([]);pin(null);search("");find("");setPage(0);}}>{c.reset}</button>
        <a className="text-blue-2 underline" href={localizedPath(locale,"/skins/"+item.slug)}>{t.details} →</a>
      </div>
      {pinned && <p className={styles.hint}>{c.compareHelp}</p>}
      {item.variants.length > 1 && <div className={styles.pills}>{item.variants.map((p,i) => <button key={p.paint} aria-pressed={index===i} onClick={() => phase(i)}>{showName(i)}</button>)}</div>}
      {!!item.max && <>
        <div className={styles.row}><label htmlFor="skin-float">{t.wear} · <b>{WEARS[grade]}</b></label><input aria-label={t.range + " " + item.min + "–" + sliderMax(item)} dir="ltr" className="input mono" inputMode="decimal"
            value={floatDraft ?? String(wear)} onFocus={e => e.target.select()} onBlur={() => editFloat(null)}
            onKeyDown={e => { if (e.key==="Enter") e.currentTarget.blur(); }}
            onChange={e => {
              const value=e.target.value.replace(",",".");
              if (!/^\d?(?:\.\d{0,8})?$/.test(value)) return;
              editFloat(value);
              if (value && Number.isFinite(+value)) setWear(clamp(+value,item.min,sliderMax(item)));
            }} />
        </div>
        <input id="skin-float" className={styles.wear} type="range" dir="ltr" min={item.min} max={sliderMax(item)} step="0.0001" value={wear} onChange={e => setWear(+e.target.value)} />
        <div className={styles.grades}>{variant.byWear.map((img,i) => img<0 ? null :
          <button key={i} title={WEARS[i]} aria-label={WEARS[i]} aria-pressed={grade===i} onClick={() => setWear(wearPoint(item,i))}>
          <Art key={variant.images[img]} code={variant.images[img]} alt="" size={128} />{grades[i]}</button>)}</div>
        <div className={styles.row}><label htmlFor="paint-seed">{c.seed} · 0–1000</label>
          <input className="input w-24" inputMode="numeric" id="paint-seed" value={seed} onBlur={() => setSeed(String(Number(seed)))}
            onChange={e => { if (/^\d{0,4}$/.test(e.target.value) && +e.target.value<=1000) setSeed(e.target.value); }} /></div>
      </>}
      {canDecorate(item) && !pinned && <div className="mt-3">
        <button className="btn btn-ghost btn-sm" aria-expanded={palette} onClick={() => {open(!palette);setStickerError(false);}}>{palette ? "−" : "+"} {t.stickers} · {stickers.length}/5</button>
        {stickers.map((s,i) => <button className={styles.remove} key={i} onClick={() => change(stickers.filter((_,n)=>i!==n))}>{s.row[1]} ×</button>)}
        {palette && <>
          <input className="input mt-3 w-full" type="search" maxLength={70} aria-label={t.stickers} placeholder="Katowice 2014" value={stickerQuery} onChange={e => { find(e.target.value); setPage(0); }} />
          <div key={page+":"+stickerQuery} className={styles.palette}>
            {stickerError ? t.unloaded : !choices ? "…" : !choices.length ? t.noMatch : choices.slice(page*24,(page+1)*24).map(row => <button key={row[0]} title={row[1]} disabled={stickers.length>=5} onClick={() => change([...stickers,{row,x:32+stickers.length*9,y:46}])}>
            <Art code={row[7]} alt="" size={96} /><span>{row[1]}</span></button>)}
          </div>
          {choices && choices.length>24 && <div className={styles.row}>
            <button className="btn btn-ghost btn-sm" disabled={!page} onClick={() => setPage(page-1)}>{t.previous}</button>
            <span>{page+1} / {Math.ceil(choices.length/24)}</span>
            <button className="btn btn-ghost btn-sm" disabled={(page+1)*24>=choices.length} onClick={() => setPage(page+1)}>{t.next}</button>
          </div>}
        </>}
      </div>}
      <p className={styles.hint}>{c.note}</p>
      <div className={styles.actions}>
        <a href={url} className="btn btn-primary" onClick={() => track("tool_complete","cs2-skin-viewer")}>{c.inspect} →</a>
        <button className="btn btn-ghost" onClick={copy}>{copied === url ? "✓ " : ""}{c.copy}</button>
        <a href={market(item,wear)} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-2 underline">Steam Market →</a>
      </div>
      {manual === url && <input readOnly className="input mt-2 w-full" aria-label={c.copy} value={url} onFocus={e => e.target.select()} />}
    </div>
  </div>;
}
