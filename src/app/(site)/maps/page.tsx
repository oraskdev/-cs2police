import Link from "next/link";
import { ACTIVE_DUTY_MAPS, MAPS, RESERVE_MAPS, TOTAL_CALLOUTS, UPDATED, POOL_SOURCES, type GameMap } from "@/content/maps";
import { abs, pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs, Notice, SectionHead } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { MiniSchematic } from "./MiniSchematic";

export const metadata = pageMeta({
  title: "CS2 Map Callouts & Guides: All Active Duty Maps",
  description: "CS2 map callouts for every Active Duty map and popular reserve maps, each with an original labelled schematic, a full callout list by area and a quiz.",
  path: "/maps",
});

function MapCard({ m }: { m: GameMap }) {
  return (
    <li>
      <Link href={`/maps/${m.slug}`} className="panel panel-hover group flex h-full gap-4 p-4">
        <span className="block h-[92px] w-[84px] shrink-0 overflow-hidden rounded-lg border border-line bg-[#0a121f] p-1"><MiniSchematic map={m} /></span>
        <span className="min-w-0">
          <span className="display block text-xl font-semibold text-silver group-hover:text-blue-2">{m.name}</span>
          <span className="mono mt-0.5 block text-xs text-dim">{m.file}</span>
          <span className="mt-2 flex flex-wrap gap-2">
            <span className="badge badge-blue">{m.callouts.length} callouts</span>
            <span className="badge">{m.status === "active-duty" ? "Active Duty" : "Reserve"}</span>
          </span>
          <span className="mt-2 block text-sm leading-snug text-mute">{m.type}, sites {m.sites.join(" and ")}. Schematic, callout table and quiz.</span>
        </span>
      </Link>
    </li>
  );
}

export default function MapsIndexPage() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Maps" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Map callouts</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 map callouts and guides</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          {TOTAL_CALLOUTS} verified callouts across {MAPS.length} Counter-Strike 2 maps: the {ACTIVE_DUTY_MAPS.length} maps in the current Active Duty pool and {RESERVE_MAPS.length} popular reserve maps. Each map page has an original labelled schematic, every callout grouped by area with a plain description, and a link to quiz yourself.
        </p>
      </header>

      <section className="mt-10" aria-label="Active Duty maps">
        <SectionHead eyebrow="Premier and tournaments" title="Active Duty maps" lead={`The seven-map pool as of the July 2026 Premier Season Five update: ${ACTIVE_DUTY_MAPS.map((m) => m.name).join(", ")}.`} />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ACTIVE_DUTY_MAPS.map((m) => <MapCard key={m.slug} m={m} />)}</ul>
      </section>

      <section className="mt-12" aria-label="Reserve maps">
        <SectionHead eyebrow="Competitive matchmaking" title="Reserve maps" lead="Not in the Active Duty pool at the moment, but still played in Competitive matchmaking and worth knowing." />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{RESERVE_MAPS.map((m) => <MapCard key={m.slug} m={m} />)}</ul>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          <h2 className="!mt-0">How to use these map guides</h2>
          <p>A callout is a short, shared name for a position, used in voice chat so that “one Jungle, one Stairs” means the same thing to all five players. Start with the map you play most. Read the schematic from T Spawn at the bottom to CT Spawn at the top, select zones to see what each one is, then use the table underneath to check alternative names.</p>
          <p>When the names feel familiar, test yourself with the <Link href="/cs2-callout-trainer">CS2 Interactive Map Callout Trainer</Link>, which highlights one zone at a time and asks you to name it. If you heard a call in a match and do not know which map or place it refers to, type it into the <Link href="/cs2-map-callouts">callouts finder</Link>.</p>
          <h2>About the schematics</h2>
          <p>Every diagram here is an original abstract drawing made by CS2Police from our own grid data. Boxes are named positions and lines are the routes between them. They are marked “Schematic — not to scale” because they show how positions connect rather than real distances or sightlines, and they are not copies of the in-game radar. The same information is always available as text in the callout table, so nothing depends on being able to see the image.</p>
          <h2>How callouts were chosen and checked</h2>
          <p>Callouts are community language and vary between regions and teams. We list a name only when it appears in at least two published callout references, and we write each description ourselves. Names we could not confirm are left out instead of guessed. Map pool status follows Valve’s July 2026 update, in which Cache replaced Overpass; Train left the pool in January 2026 when Anubis returned.</p>
        </article>
        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">About this section</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">Last reviewed</dt><dd className="mono text-silver"><time dateTime={UPDATED}>{UPDATED}</time></dd></div>
              <div><dt className="text-dim">Coverage</dt><dd className="text-mute">{MAPS.length} maps, {TOTAL_CALLOUTS} callouts</dd></div>
              <div>
                <dt className="text-dim">Sources</dt>
                <dd>
                  <ul className="mt-1 space-y-1">
                    {[{ label: "Total CS — CS2 callouts", url: "https://totalcsgo.com/callouts" }, { label: "CSDB — CS2 maps and callouts", url: "https://csdb.gg/maps/" }, ...POOL_SOURCES].map((s) => (
                      <li key={s.url}><a href={s.url} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2 break-words">{s.label}</a></li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </div>
          <Notice>CS2Police is independent and not affiliated with Valve or Steam. No Valve radar images or game art are used on these pages.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Maps", path: "/maps" }])} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", name: "CS2 map callout guides", itemListElement: MAPS.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: `${m.name} callouts`, url: abs(`/maps/${m.slug}`) })) }} />
    </div>
  );
}
