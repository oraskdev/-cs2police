import Link from "next/link";
import { GRENADE_LABEL, GRENADE_TYPES, LINEUPS, LINEUP_MAP_NAME, LINEUP_SOURCE } from "@/content/lineups";
import { LINEUP_PAGE_MAPS, PAGE_LINEUPS, pageLineupsFor } from "@/content/lineups/pages";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";

const PATH = "/lineups";
export const metadata = pageMeta({
  title: "CS2 Grenade Lineups by Map: Smokes, Flashes & Molotovs",
  description: `${PAGE_LINEUPS.length} CS2 grenade lineups on ${LINEUP_PAGE_MAPS.length} maps from an open, MIT-licensed dataset, each with stand spot, aim angle, landing spot and a practice command.`,
  path: PATH,
});

const FAQ = [
  { q: "Where do these lineups come from?", a: `From ${LINEUP_SOURCE.repo}, an open project that records lineups in-game with CS2's annotation tool and publishes them under the ${LINEUP_SOURCE.licence} licence. We import complete records only and credit the author on every page.` },
  { q: "Why do some lineups in the finder not have their own page?", a: "A lineup gets a page only when the author wrote a standing or aiming instruction. Lineups with coordinates but no instructions are still in the lineup finder, but a page with only numbers would not help anyone." },
  { q: "Are the lineups checked after map updates?", a: "Not individually. The snapshot date is shown on every page; when Valve changes a map, a lineup can stop working until the dataset is updated." },
];

export default function LineupsHub() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Lineups" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Grenade lineups</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 grenade lineups</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{PAGE_LINEUPS.length} smoke, flash, molotov and HE lineups with written instructions, from an open dataset of {LINEUPS.length} lineups. Pick a map, open a lineup and copy its practice command into a private match. To search and filter, use the <Link href="/cs2-grenade-lineup-finder" className="underline">lineup finder</Link>; to test yourself, try the <Link href="/cs2-smoke-lineup-trainer" className="underline">smoke</Link> and <Link href="/cs2-flashbang-lineup-trainer" className="underline">flashbang</Link> quizzes.</p>
      </header>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LINEUP_PAGE_MAPS.map((m) => {
          const list = pageLineupsFor(m);
          return (
            <li key={m}>
              <Link href={`/lineups/${m}`} className="panel panel-hover group block h-full p-4">
                <span className="display block text-xl font-semibold text-silver group-hover:text-blue-2">{LINEUP_MAP_NAME[m]}</span>
                <span className="mt-2 flex flex-wrap gap-2">
                  {GRENADE_TYPES.map((t) => { const c = list.filter((l) => l.type === t).length; return c ? <span key={t} className="badge">{c} {GRENADE_LABEL[t].split(" ")[0].toLowerCase()}</span> : null; })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <section className="prose-cs mt-12 max-w-3xl">
        <h2>Frequently asked questions</h2>
        {FAQ.map((f) => <div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>)}
      </section>
      <div className="mt-8"><Notice>Positions are plotted from the dataset&apos;s own coordinates; no Valve radar images are used. CS2Police is independent and not affiliated with Valve.</Notice></div>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Lineups", path: PATH }])} />
      <JsonLd data={faqLd(FAQ)} />
    </div>
  );
}
