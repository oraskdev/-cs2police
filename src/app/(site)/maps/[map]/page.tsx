import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AREA_ORDER, MAPS, getMap, mapSeo } from "@/content/maps";
import { articleLd, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { getTool } from "@/tools/registry";
import { MapExplorer } from "@/tools/practice/MapSchematic";
import { GRENADE_LABEL, GRENADE_TYPES } from "@/content/lineups";
import { lineupPath, lineupSeo, pageLineupsFor } from "@/content/lineups/pages";

export const dynamicParams = false;

export function generateStaticParams() {
  return MAPS.map((m) => ({ map: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ map: string }> }): Promise<Metadata> {
  const m = getMap((await params).map);
  if (!m) return {};
  const seo = mapSeo(m);
  return pageMeta({ title: seo.title, description: seo.description, path: seo.path, type: "article", modifiedTime: m.updated });
}

const RELATED = ["cs2-callout-trainer", "cs2-map-callouts", "cs2-round-timers", "cs2-gameplay-review", "cs2-aim-trainer", "reaction-time-test"];

export default async function MapPage({ params }: { params: Promise<{ map: string }> }) {
  const m = getMap((await params).map);
  if (!m) notFound();
  const seo = mapSeo(m);
  const numbered = m.callouts.map((c, i) => ({ ...c, n: i + 1 }));
  const groups = AREA_ORDER.map((area) => ({ area, items: numbered.filter((c) => c.area === area) })).filter((g) => g.items.length > 0);
  const counts = groups.map((g) => `${g.items.length} on the ${g.area === "Mid" ? "middle of the map" : g.area}`);
  const countText = `${counts.slice(0, -1).join(", ")} and ${counts[counts.length - 1]}`;
  const faq = [
    { q: `How many callouts does ${m.name} have?`, a: `This guide lists ${m.callouts.length} widely used ${m.name} callouts: ${countText}. Teams often add their own names for smaller spots, so there is no single official total.` },
    ...m.faq,
  ];
  const others = MAPS.filter((x) => x.slug !== m.slug);
  const lineups = pageLineupsFor(m.slug);
  const related = RELATED.map((s) => getTool(s)).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live").slice(0, 6);

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Maps", href: "/maps" }, { name: m.name }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Map callouts · {m.status === "active-duty" ? "Active Duty" : "Reserve map"}</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{seo.h1}</h1>
        <div className="mt-3"><FavoriteButton kind="map" refId={m.slug} label={m.name} /></div>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          {m.name} ({m.file}) is a bomb defusal map with {m.sites.length} bombsites and {m.callouts.length} widely used callouts in this guide: {countText}. Select a zone on the schematic to see what it is called, or scroll to the table for every callout with a plain description.
        </p>
        <p className="mt-3 text-sm text-mute">{m.poolNote}</p>
      </header>

      <section aria-labelledby="schematic-h" className="mt-8">
        <h2 id="schematic-h" className="text-2xl font-bold">{m.name} callout schematic</h2>
        <div className="panel mt-4 p-3 md:p-6"><MapExplorer map={m} /></div>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          <section aria-labelledby="list-h">
            <h2 id="list-h" className="text-2xl font-bold">All {m.callouts.length} {m.name} callouts by area</h2>
            <p className="mt-2 text-mute">The numbers match the zones on the schematic above. This table contains everything the diagram shows.</p>
            {groups.map((g) => (
              <div key={g.area} className="mt-6">
                <h3 className="display text-lg font-semibold text-silver">{g.area} <span className="mono text-sm font-normal text-dim">({g.items.length})</span></h3>
                <div className="table-wrap mt-2">
                  <table className="table">
                    <caption className="sr-only">{m.name} callouts: {g.area}</caption>
                    <thead><tr><th scope="col">#</th><th scope="col">Callout</th><th scope="col">Also called</th><th scope="col">Where it is</th></tr></thead>
                    <tbody>
                      {g.items.map((c) => (
                        <tr key={c.id} id={`callout-${c.id}`}>
                          <td className="mono text-dim">{c.n}</td>
                          <td className="font-semibold text-silver">{c.name}</td>
                          <td className="text-mute">{c.aliases.length ? c.aliases.join(", ") : "–"}</td>
                          <td className="min-w-[220px] leading-relaxed text-[#cdd8ea]">{c.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>

          <div className="prose-cs">
            <section>
              <h2>How {m.name} is laid out</h2>
              {m.overview.map((p, i) => <p key={i}>{p}</p>)}
            </section>
            <section>
              <h2>Practise {m.name} callouts</h2>
              <p>Reading a list only goes so far. The <Link href="/cs2-callout-trainer">CS2 Interactive Map Callout Trainer</Link> highlights one zone of this schematic at a time and asks you to name it from four options; choose {m.name} in the map menu. To look up a call you heard mid-match, use the <Link href="/cs2-map-callouts">callouts finder</Link>, which searches every map at once.</p>
              <p>The schematic shows how positions connect, not real distances or sightlines. Once you know the names, walk the routes in a private match so that each name is attached to the real place.</p>
              <p>For a full session, the <Link href={`/maps/${m.slug}/training`}>{m.name} training page</Link> combines a locked {m.name} callout quiz{lineups.length ? ", a smoke lineup quiz" : ""} and a timed warm-up routine.</p>
            </section>
            <section>
              <h2>{m.name} grenade lineups</h2>
              {lineups.length ? (
                <>
                  <p>{lineups.length} {m.name} lineups with written instructions, from the open CS2-annotations dataset: {GRENADE_TYPES.map((t) => [t, lineups.filter((l) => l.type === t).length] as const).filter(([, n]) => n).map(([t, n]) => `${n} ${GRENADE_LABEL[t].toLowerCase()}`).join(", ")}. A few to start with:</p>
                  <ul>
                    {lineups.filter((l) => l.type === "smoke").concat(lineups.filter((l) => l.type !== "smoke")).slice(0, 6).map((l) => <li key={l.id}><Link href={lineupPath(l)}>{lineupSeo(l).h1}</Link> ({GRENADE_LABEL[l.type].toLowerCase()})</li>)}
                  </ul>
                  <p><Link href={`/lineups/${m.slug}`}>All {m.name} lineups</Link></p>
                </>
              ) : <p>The open lineup dataset we use has no {m.name} lineups yet, so none are listed here.</p>}
            </section>
            <section>
              <h2>Frequently asked questions</h2>
              <div className="not-prose">
                {faq.map((f) => (
                  <details key={f.q} className="faq">
                    <summary>{f.q}</summary>
                    <div className="faq-a">{f.a}</div>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </article>

        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">About this guide</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">Last updated</dt><dd className="mono text-silver"><time dateTime={m.updated}>{m.updated}</time></dd></div>
              <div><dt className="text-dim">Map</dt><dd className="text-mute">{m.name} ({m.file}), {m.type.toLowerCase()}, sites {m.sites.join(" and ")}</dd></div>
              <div>
                <dt className="text-dim">Sources</dt>
                <dd>
                  <ul className="mt-1 space-y-1">
                    {m.sources.map((s) => (
                      <li key={s.url}><a href={s.url} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2 break-words">{s.label}</a></li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-dim">Callout names were checked against the references above; descriptions and the schematic are original to CS2Police.</p>
          </div>
          <nav aria-labelledby="other-maps-h" className="panel p-5">
            <h2 id="other-maps-h" className="display text-base font-semibold">Other map callouts</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {others.map((o) => <li key={o.slug}><Link href={`/maps/${o.slug}`} className="btn btn-ghost btn-sm">{o.name}</Link></li>)}
            </ul>
            <p className="mt-3 text-sm"><Link href="/maps" className="inline-flex min-h-[32px] items-center text-blue-2 underline underline-offset-2">All CS2 map guides</Link></p>
          </nav>
          <Notice>Original schematic, not to scale. CS2Police is independent and not affiliated with Valve; no radar images or game art are used.</Notice>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-14" aria-labelledby="related-h">
          <h2 id="related-h" className="text-2xl font-bold">Related tools</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <ToolCard key={r.slug} t={r} />)}</div>
        </section>
      )}

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Maps", path: "/maps" }, { name: m.name, path: seo.path }])} />
      <JsonLd data={articleLd({ title: seo.title, description: seo.description, path: seo.path, published: m.updated, modified: m.updated })} />
      <JsonLd data={faqLd(faq)} />
    </div>
  );
}
