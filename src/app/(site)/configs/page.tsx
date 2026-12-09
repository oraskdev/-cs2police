import type { Metadata } from "next";
import Link from "next/link";
import { abs } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { LIBRARY_INDEX_MIN, SORTS, countByType, indexableConfigs, listPublic } from "@/lib/config-library/server";
import { LIBRARY_RATING_MIN, LIBRARY_TYPES, TYPE_LABEL, isLibraryType } from "@/lib/config-library/constants";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const TITLE = "CS2 Config Library: Community Crosshairs, Binds & Autoexecs";
const DESCRIPTION = "Browse CS2 configs shared by players: crosshairs, viewmodels, binds, buy binds, autoexecs and more. Every config is checked for cheat commands and reviewed.";

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const filtered = Object.keys(sp).some((k) => one(sp[k]));
  // Thin or filtered views stay out of the index: only the plain index with enough real configs is indexable.
  const enough = (await indexableConfigs().catch(() => [])).length >= LIBRARY_INDEX_MIN;
  const index = enough && !filtered;
  const url = abs("/configs");
  return {
    title: TITLE, description: DESCRIPTION,
    alternates: { canonical: url },
    robots: index ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title: TITLE, description: DESCRIPTION, url, type: "website", images: [{ url: `${abs("/og")}?title=${encodeURIComponent("CS2 Config Library")}`, width: 1200, height: 630 }] },
  };
}

export default async function ConfigLibraryPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const type = isLibraryType(one(sp.type)) ? one(sp.type) : "";
  const sort = one(sp.sort) in SORTS ? one(sp.sort) : "newest";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const [res, counts] = await Promise.all([
    listPublic({ q: one(sp.q), type, sort, page }).catch(() => null),
    countByType().catch(() => ({} as Record<string, number>)),
  ]);
  const href = (p: Record<string, string>) => {
    const q = new URLSearchParams({ ...(res?.q ? { q: res.q } : {}), ...(type ? { type } : {}), ...(sort !== "newest" ? { sort } : {}), ...p });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    const s = q.toString();
    return `/configs${s ? `?${s}` : ""}`;
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Tools", href: "/tools" }, { name: "Config Studio", href: "/tools/config-studio" }, { name: "Config library" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Community · {total} published {total === 1 ? "config" : "configs"}</p>
        <h1 className="mt-1 text-3xl font-bold md:text-[2.4rem]">CS2 config library</h1>
        <p className="mt-3 text-lg leading-relaxed text-[#cdd8ea]">Crosshairs, viewmodels, binds and autoexecs that players chose to share from their Cloud Config Vault. Every config is checked automatically before it appears: commands that need sv_cheats, multi-action and null-bind scripts, looping aliases, links and HTML are refused, and anything unusual waits for a moderator. Configs are text only; review a config before you use it.</p>
        <p className="mt-3 text-sm text-mute">Want to share yours? Save it in the <Link className="text-blue-2 underline" href="/vault">Cloud Config Vault</Link> and choose “Publish to library”. Build a new one with the <Link className="text-blue-2 underline" href="/tools/config-studio">Config Studio tools</Link>.</p>
      </header>

      <form method="get" action="/configs" className="mt-6 flex flex-wrap items-end gap-2" role="search">
        <label className="grid min-w-0 flex-1 gap-1 text-sm text-mute">Search
          <input className="input" type="search" name="q" defaultValue={res?.q ?? ""} maxLength={80} placeholder="e.g. small green dot, jump bind…" />
        </label>
        {type && <input type="hidden" name="type" value={type} />}
        <label className="grid gap-1 text-sm text-mute">Sort
          <select className="select" name="sort" defaultValue={sort}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <button className="btn btn-primary">Search</button>
      </form>
      <nav aria-label="Filter by type" className="mt-3 flex flex-wrap gap-2">
        <Link href={href({ type: "", page: "" })} className={`btn btn-sm ${!type ? "btn-primary" : "btn-ghost"}`} aria-current={!type ? "page" : undefined}>All</Link>
        {LIBRARY_TYPES.map((t) => (
          <Link key={t} href={href({ type: t, page: "" })} className={`btn btn-sm ${type === t ? "btn-primary" : "btn-ghost"}`} aria-current={type === t ? "page" : undefined}>{TYPE_LABEL[t]}{counts[t] ? ` (${counts[t]})` : ""}</Link>
        ))}
      </nav>

      {res === null ? <p className="mt-6 text-mute">The library could not be loaded right now. Please try again shortly.</p> : res.items.length === 0 ? (
        <div className="card mt-6 p-6 text-mute">
          <p>{res.q || type ? "No published configs match these filters." : "No configs have been published yet."}</p>
          <p className="mt-2">Be the first: save a config in your <Link className="text-blue-2 underline" href="/vault">vault</Link> and publish it.</p>
        </div>
      ) : (
        <>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {res.items.map((c) => (
              <li key={c.id}>
                <Link href={`/configs/${c.slug}`} className="card panel-hover flex h-full flex-col p-4">
                  <span className="text-xs uppercase tracking-wider text-blue-2">{c.typeLabel}</span>
                  <span className="mt-1 break-words font-semibold text-silver">{c.title}</span>
                  {c.description && <span className="mt-1 line-clamp-2 break-words text-sm text-mute">{c.description}</span>}
                  <span className="mt-auto pt-3 text-xs text-mute">
                    {c.creator ? `by ${c.creator}` : "by an anonymous player"}
                    {" · "}{c.rating.average !== null ? `★ ${c.rating.average} (${c.rating.count})` : `${c.rating.count} rating${c.rating.count === 1 ? "" : "s"}`}
                    {" · "}{c.copyCount} copies
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {res.pages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center gap-3 text-sm">
              {res.page > 1 && <Link className="btn btn-ghost btn-sm" href={href({ page: String(res.page - 1) })} rel="prev">Previous</Link>}
              <span className="text-mute">Page {res.page} of {res.pages}</span>
              {res.page < res.pages && <Link className="btn btn-ghost btn-sm" href={href({ page: String(res.page + 1) })} rel="next">Next</Link>}
            </nav>
          )}
        </>
      )}
      <p className="mt-8 max-w-3xl text-sm text-mute">Ratings are from signed-in players, one per player; the average is shown once a config has {LIBRARY_RATING_MIN} ratings. Copy and download counts are counted once per visitor per day. Found something that breaks the rules? Use “Report” on the config page.</p>
    </div>
  );
}
