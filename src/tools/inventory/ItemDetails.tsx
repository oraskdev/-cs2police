"use client";
import { useEffect, useRef, useState } from "react";
import { fmtUsd, iconUrl, validInspect, type InventoryItem } from "./shared";

export function ItemImage({ icon, large = false, size = 48 }: { icon: string | null; large?: boolean; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = icon ? iconUrl(icon, large) : null;
  const style = large ? undefined : { width: size, height: size };
  if (!url || failed === url) return <span aria-label="Artwork unavailable" role="img" style={style} className="grid shrink-0 place-items-center rounded-md bg-ink text-dim">◇</span>;
  return <img src={url} alt={large ? "Steam inventory artwork" : ""} onError={() => setFailed(url)} width={large ? 512 : size} height={large ? 384 : size} loading={large ? "eager" : "lazy"} style={style} className={large ? "mx-auto h-40 max-w-full object-contain" : "shrink-0 rounded-md bg-ink object-contain"} />;
}

function GameImage({ inspect }: { inspect: string }) {
  const [start, setStart] = useState(0);
  const [message, setMessage] = useState("");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (!start) return;
    const controller = new AbortController();
    let blobUrl = "";
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function render() {
      try {
        const res = await fetch("/api/inventory/screenshot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inspect }), signal: controller.signal });
        if (res.status === 202 && ++attempts < 6) {
          const wait = Number(res.headers.get("retry-after")) || 10;
          setMessage("The in-game image is rendering…");
          timer = setTimeout(render, Math.max(2, wait) * 1000);
          return;
        }
        if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "The image is still processing. Try again shortly.");
        }
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        blobUrl = URL.createObjectURL(blob);
        setImage(blobUrl); setMessage("");
      } catch (e) {
        if (controller.signal.aborted) return;
        setMessage(e instanceof Error ? e.message : "The image could not be loaded.");
      }
      if (!controller.signal.aborted) setBusy(false);
    }
    void render();
    return () => { controller.abort(); clearTimeout(timer); if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [start, inspect]);
  return <div className="mt-4">
    {image ? <img src={image} alt="In-game render of the selected copy" className="w-full rounded-lg" /> :
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setBusy(true); setMessage("Requesting the in-game image…"); setStart(n => n + 1); }}>View in-game image</button>}
    {message && <p role="status" className="mt-2 text-sm text-mute">{message}</p>}
    {message && !busy && !image && <div className="mt-3 space-y-2 text-sm">
      <p className="text-mute">You can also paste this copy’s inspect link into CS2 Inspects to render it in your browser.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
          try { await navigator.clipboard.writeText(inspect); setCopyState("copied"); }
          catch { setCopyState("manual"); }
        }}>{copyState === "copied" ? "Inspect link copied" : "Copy inspect link"}</button>
        <a href="https://inspectskins.com/screenshots" className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer">Open screenshot viewer</a>
      </div>
      {copyState === "manual" && <input aria-label="Inspect link to copy" className="input mono" readOnly value={inspect} onFocus={e => e.currentTarget.select()} />}
    </div>}
  </div>;
}

export function ItemDetails({ item, close, refresh }: { item: InventoryItem; close: () => void; refresh?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const copies = item.copies ?? [];
  const copy = copies[index];
  const fields = [
    ["Float", copy?.wear], ["Pattern seed", copy?.pattern], ["Finish catalog", copy?.finish], ["Name tag", copy?.nameTag],
    ["Stickers", copy?.stickers?.join(" · ") || undefined], ["Charms", copy?.charms?.join(" · ") || undefined], ["Steam asset ID", copy?.assetId],
  ].filter(([, value]) => value !== undefined);
  const inspect = copy?.inspect;
  return <dialog ref={dialog} onClose={close} aria-label="Item details" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,32rem)] overflow-y-auto rounded-xl border border-line-2 bg-ink p-5 text-silver backdrop:bg-black/70">
    <header className="flex items-start justify-between gap-4"><h3 className="display text-xl font-bold">{item.marketHashName ?? item.name}</h3><button autoFocus type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}>Close</button></header>
    <ItemImage icon={item.icon} large />
    {item.priceCents !== null && <p className="my-2 text-sm text-mute">Estimated price per item · {fmtUsd(item.priceCents)}</p>}
    {copies.length > 1 && <label className="block text-sm">Item copy<select className="select mt-1" value={index} onChange={e => setIndex(Number(e.target.value))}>{copies.map((c, n) => <option key={n} value={n}>{n + 1}{c.assetId ? " · " + c.assetId : ""}</option>)}</select></label>}
    {fields.length > 0 && <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">{fields.map(([label, value]) => <div key={label} className="contents"><dt className="text-dim">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>}
    {copy?.wear === undefined && !inspect && <p className="my-3 text-sm text-mute">This inventory response includes no float or inspect link for this copy.</p>}
    <div className="flex flex-wrap gap-2">
      {!copies.length && refresh && <button type="button" className="btn btn-ghost" onClick={() => { dialog.current?.close(); refresh(); }}>Get fresh item details</button>}
      {item.marketable && item.marketHashName && <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={"https://steamcommunity.com/market/listings/730/" + encodeURIComponent(item.marketHashName)}>Open Steam Market</a>}
      {validInspect(inspect) && <a className="btn btn-ghost" href={inspect}>Inspect in CS2</a>}
    </div>
    {validInspect(inspect) && <GameImage key={inspect} inspect={inspect} />}
  </dialog>;
}
