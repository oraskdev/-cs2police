import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { buildSearchIndex } from "@/lib/search/sources";
import { groupHits, searchDocs } from "@/lib/search/fuzzy";
import { SearchResultRow } from "@/components/search/SiteSearch";
import { SearchTrack } from "@/components/search/SearchTrack";

// Internal search results are never indexed (thin, query-dependent pages).
export const metadata = pageMeta({ title: "Search CS2Police", description: "Search CS2Police tools, map callouts, guides, console commands and news.", path: "/search", noindex: true });

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const index = await buildSearchIndex();
  const hits = q ? searchDocs(index.docs, q, 120) : [];
  const groups = groupHits(hits, Object.fromEntries(index.groups.map((g) => [g.type, g.label])), 12);
  const byId = new Map(index.docs.map((d) => [d.id, d]));
  const suggested = index.suggested.map((id) => byId.get(id)).filter((d) => !!d);

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Search" }]} />
      <header className="mt-5 max-w-3xl">
        <h1 className="text-3xl font-bold md:text-[2.6rem]">{q ? <>Search results for “{q}”</> : "Search CS2Police"}</h1>
        <p className="mt-3 text-mute">Tip: press <kbd className="mono rounded border border-line-2 px-1">Ctrl K</kbd> or <kbd className="mono rounded border border-line-2 px-1">/</kbd> on any page to search instantly.</p>
      </header>
      <form method="get" action="/search" role="search" className="panel mt-6 flex max-w-3xl flex-wrap items-end gap-3 p-4">
        <div className="min-w-0 flex-1">
          <label htmlFor="search-page-q" className="label">Tools, maps, callouts, guides, console commands and news</label>
          <input id="search-page-q" name="q" type="search" className="input" defaultValue={q} maxLength={100} autoComplete="off" />
        </div>
        <button className="btn btn-primary">Search</button>
      </form>

      <div className="mt-8 max-w-3xl">
        {!q ? (
          <section aria-labelledby="sug-h">
            <h2 id="sug-h" className="text-xl font-bold">Suggested</h2>
            <ul className="mt-3 grid gap-2">{suggested.map((d) => <li key={d.id}><Link href={d.url} className="panel panel-hover block p-3"><SearchResultRow doc={d} /></Link></li>)}</ul>
          </section>
        ) : hits.length === 0 ? (
          <p className="text-mute" role="status">No results for “{q}”. Try a shorter or different word, such as “crosshair”, “VAC” or a map name, or browse <Link className="text-blue-2 underline" href="/tools">all tools</Link>.</p>
        ) : (
          <>
            <p className="text-sm text-dim" role="status">{hits.length} result{hits.length === 1 ? "" : "s"}</p>
            {groups.map((g) => (
              <section key={g.type} className="mt-6" aria-labelledby={`sr-${g.type}`}>
                <h2 id={`sr-${g.type}`} className="text-xl font-bold">{g.label}</h2>
                <ul className="mt-3 grid gap-2">{g.hits.map((h) => <li key={h.doc.id}><Link href={h.doc.url} className="panel panel-hover block p-3"><SearchResultRow doc={h.doc} /></Link></li>)}</ul>
              </section>
            ))}
          </>
        )}
      </div>
      {q && <SearchTrack q={q} results={hits.length} />}
    </div>
  );
}
