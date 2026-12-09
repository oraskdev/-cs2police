"use client";
import { useState } from "react";

/** Download PNG, copy link and the native share sheet (where the browser has one). */
export function ShareButtons({ pageUrl, imageUrl, title, filename }: { pageUrl?: string | null; imageUrl: string; title: string; filename: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  async function copy() {
    if (!pageUrl) return;
    try { await navigator.clipboard.writeText(pageUrl); setMsg("Link copied."); } catch { setMsg("Copy failed. Select the link and copy it manually."); }
  }
  async function share() {
    try {
      const blob = await (await fetch(imageUrl)).blob();
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ title, files: [file], ...(pageUrl ? { url: pageUrl } : {}) });
      else if (pageUrl) await navigator.share({ title, url: pageUrl });
    } catch { /* cancelled */ }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a className="btn btn-primary btn-sm" href={imageUrl} download={filename} rel="nofollow">Download PNG</a>
      {pageUrl && <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>Copy link</button>}
      {canShare && <button type="button" className="btn btn-ghost btn-sm" onClick={share}>Share…</button>}
      <span aria-live="polite" className="text-sm text-mute">{msg}</span>
    </div>
  );
}
