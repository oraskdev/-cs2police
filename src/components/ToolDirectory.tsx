"use client";
import { useEffect, useMemo, useState } from "react";
import { track } from "./client-ui";
import { ToolCard } from "./ToolCard";
import { useToolPreferences } from "./ToolPreferences";
import type { ToolCategory } from "@/tools/types";

type T = { slug: string; name: string; blurb: string; category: ToolCategory; keywords: string[] };

/** Client-side search over the full, server-rendered list (all links exist in the HTML for crawlers). */
export function ToolDirectory({ tools, categories }: { tools: T[]; categories: { id: ToolCategory; label: string }[] }) {
  const [q, setQ] = useState("");
  const {favorites,recent}=useToolPreferences();
  const [view,setView]=useState<"all"|"favorites"|"recent">("all");
  const [cat, setCat] = useState<ToolCategory | "all">("all");
  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return tools.filter((t) => (view === "all" || (view === "favorites" ? favorites : recent).includes(t.slug)) && (cat === "all" || t.category === cat) && words.every((w) => `${t.name} ${t.blurb} ${t.keywords.join(" ")}`.toLowerCase().includes(w)));
  }, [q, cat, tools, view, favorites, recent]);
  // Search analytics (query text + result count only) so no-result searches show up in the admin.
  useEffect(() => {
    const term = q.trim().toLowerCase().slice(0, 60);
    if (term.length < 3) return;
    const id = window.setTimeout(() => track("search", undefined, { q: term, results: filtered.length }), 1500);
    return () => window.clearTimeout(id);
  }, [q, filtered.length]);
  return (
    <div className="mt-8">
      <div className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="flex-1">
          <label htmlFor="tool-search" className="sr-only">Search tools</label>
          <input id="tool-search" type="search" className="input" placeholder="Search tools — e.g. sensitivity, crosshair, VAC…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </div>
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
          {[{ id: "all" as const, label: "All" }, ...categories].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={`btn btn-sm ${cat === c.id ? "btn-primary" : "btn-ghost"}`}>{c.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Tool collection">{(["all","favorites","recent"] as const).map(v=><button key={v} type="button" aria-pressed={view===v} className={`btn btn-sm ${view===v?"btn-primary":"btn-ghost"}`} onClick={()=>setView(v)}>{v==="all"?"All tools":v==="favorites"?"★ Favorites ("+favorites.length+")":"Recently used ("+recent.length+")"}</button>)}</div>
      <p className="mt-4 text-sm text-dim" aria-live="polite">{filtered.length} of {tools.length} tools</p>
      {categories.filter((c) => cat === "all" || cat === c.id).map((c) => {
        const list = filtered.filter((t) => t.category === c.id);
        if (!list.length) return null;
        return (
          <section key={c.id} className="mt-8" aria-labelledby={`cat-${c.id}`}>
            <h2 id={`cat-${c.id}`} className="text-xl font-bold">{c.label}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((t) => <ToolCard key={t.slug} t={t} compact />)}</div>
          </section>
        );
      })}
      {filtered.length === 0 && <p className="mt-8 text-mute">No tools match that search. Try a broader term such as “sensitivity” or “steam”.</p>}
    </div>
  );
}
