"use client";
import { useEffect, useState } from "react";

type Item = { title: string; url: string; publishedAt: string | null; summary: string | null; isUpdate: boolean };
type Data = { available: boolean; lastChecked: string | null; items: Item[] };

export default function PatchTracker() {
  return <div className="live-tool-list"><PatchTrackerContent /></div>;
}

function PatchTrackerContent() {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [only, setOnly] = useState(false);
  useEffect(() => { fetch("/api/patches").then((r) => r.json()).then(setD).catch(() => setFailed(true)); }, []);
  if (failed) return <p role="alert" className="text-danger">Could not load the tracker. Check your connection.</p>;
  if (!d) return <p className="text-mute" role="status">Loading official posts…</p>;
  if (!d.available || d.items.length === 0) return <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">No official posts have been fetched yet. The tracker checks Valve’s announcement feed hourly; nothing is shown until real posts are stored.</p>;
  const items = only ? d.items.filter((i) => i.isUpdate) : d.items;
  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mute">Last checked {d.lastChecked ? new Date(d.lastChecked).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—"} · {d.items.length} official posts tracked</p>
        <label className="flex min-h-11 items-center gap-2 text-sm text-mute"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Release notes and updates only</label>
      </div>
      <ol className="mt-3">
        {items.map((i) => (
          <li key={i.url} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3 last:border-0">
            <div className="min-w-0">
              <time className="mono mr-3 text-xs text-dim" dateTime={i.publishedAt ?? undefined}>{i.publishedAt ? i.publishedAt.slice(0, 10) : "date unknown"}</time>
              <a href={i.url} target="_blank" rel="noopener nofollow" className="font-semibold text-silver underline-offset-4 hover:text-blue-2 hover:underline">{i.title}</a>
            </div>
            <div className="flex gap-2">
              {i.isUpdate && <span className="badge badge-blue">Update</span>}
              {i.summary && <a className="btn btn-ghost btn-sm" href={`/news/${i.summary}`}>Our summary</a>}
            </div>
          </li>
        ))}
      </ol>
      {items.length === 0 && <p className="mt-3 text-mute">No posts match that filter.</p>}
    </div>
  );
}
