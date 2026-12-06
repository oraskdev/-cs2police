"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MAPS, TOTAL_CALLOUTS } from "@/content/maps";
import { track } from "@/components/client-ui";
import { searchCallouts } from "./callouts.logic";

const LIMIT = 60;
const EXAMPLES = ["Heaven", "Banana", "Squeaky", "Connector", "Xbox", "Pit"];

export default function MapCallouts() {
  const [query, setQuery] = useState("");
  const [mapSlug, setMapSlug] = useState("");
  const tracked = useRef(false);
  const active = query.trim().length > 0 || mapSlug !== "";
  const hits = useMemo(() => (active ? searchCallouts(MAPS, query, mapSlug || undefined) : []), [active, query, mapSlug]);

  useEffect(() => {
    if (tracked.current || !query.trim() || hits.length === 0) return;
    const t = setTimeout(() => { tracked.current = true; track("tool_complete", "cs2-map-callouts"); }, 900);
    return () => clearTimeout(t);
  }, [query, hits.length]);

  const mapsHit = new Set(hits.map((h) => h.map.slug)).size;

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div>
          <label className="label" htmlFor="co-q">Callout name</label>
          <input id="co-q" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. heaven, banana, squeaky" autoComplete="off" spellCheck={false} maxLength={60} aria-describedby="co-hint" />
        </div>
        <div>
          <label className="label" htmlFor="co-map">Map</label>
          <select id="co-map" className="select" value={mapSlug} onChange={(e) => setMapSlug(e.target.value)}>
            <option value="">All maps</option>
            {MAPS.map((m) => <option key={m.slug} value={m.slug}>{m.name} ({m.callouts.length})</option>)}
          </select>
        </div>
      </div>
      <p id="co-hint" className="hint">Searches {TOTAL_CALLOUTS} callouts on {MAPS.length} maps by name, alternative name and description. Runs in your browser.</p>
      {!active && (
        <div className="mt-4">
          <p className="text-sm text-mute">Try one of these:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((e) => <button key={e} type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery(e)}>{e}</button>)}
          </div>
        </div>
      )}

      <div className="mt-5" aria-live="polite">
        {active && (
          <p className="text-sm text-mute">
            {hits.length === 0
              ? <span role="status">No callout matches “{query.trim()}”{mapSlug ? " on this map" : ""}. Check the spelling or try a shorter word. We only list callouts we could verify, so a rarely used name may be missing.</span>
              : <>{hits.length} {hits.length === 1 ? "result" : "results"} on {mapsHit} {mapsHit === 1 ? "map" : "maps"}{hits.length > LIMIT ? `, showing the first ${LIMIT}` : ""}.</>}
          </p>
        )}
        {hits.length > 0 && (
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {hits.slice(0, LIMIT).map((h) => (
              <li key={`${h.map.slug}-${h.callout.id}`} className="min-w-0 rounded-xl border border-line bg-[#0c1524] p-4">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="display text-lg font-semibold text-silver break-words">{h.callout.name}</span>
                  <span className="badge badge-blue">{h.callout.area}</span>
                </p>
                <p className="mt-1 text-sm">
                  <Link href={`/maps/${h.map.slug}`} className="inline-flex min-h-[32px] items-center font-semibold text-blue-2 underline underline-offset-2">{h.map.name} callouts</Link>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#cdd8ea]">{h.callout.description}</p>
                {h.callout.aliases.length > 0 && <p className="mt-1 text-sm text-mute">Also called: {h.callout.aliases.join(", ")}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2 className="display mt-8 text-base font-semibold">Browse a full map</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {MAPS.map((m) => <li key={m.slug}><Link href={`/maps/${m.slug}`} className="btn btn-ghost btn-sm">{m.name}</Link></li>)}
      </ul>
    </div>
  );
}
