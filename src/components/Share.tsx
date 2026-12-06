"use client";
import { useState } from "react";

export function Share({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${location.origin}${path}?utm_source=share&utm_medium=link`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-dim">Share</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
        if (navigator.share) { try { await navigator.share({ title, url: url() }); return; } catch {} }
        try { await navigator.clipboard.writeText(url()); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
      }}><span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span></button>
      <a className="btn btn-ghost btn-sm" rel="noopener nofollow" target="_blank" href={`https://www.reddit.com/submit?url=${encodeURIComponent(`https://cs2police.com${path}`)}&title=${encodeURIComponent(title)}`}>Reddit</a>
      <a className="btn btn-ghost btn-sm" rel="noopener nofollow" target="_blank" href={`https://x.com/intent/post?url=${encodeURIComponent(`https://cs2police.com${path}`)}&text=${encodeURIComponent(title)}`}>X</a>
    </div>
  );
}
