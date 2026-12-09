import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GRENADE_LABEL, GRENADE_TYPES, LINEUPS, LINEUP_MAP_NAME, LINEUP_SOURCE, type LineupMap } from "@/content/lineups";
import { LINEUP_PAGES_UPDATED, LINEUP_PAGE_MAPS, lineupPath, lineupSeo, pageLineupsFor } from "@/content/lineups/pages";
import { getMap } from "@/content/maps";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";

export const dynamicParams = false;

export function generateStaticParams() {
  return LINEUP_PAGE_MAPS.map((map) => ({ map }));
}

function seo(map: LineupMap) {
  const name = LINEUP_MAP_NAME[map];
  const n = pageLineupsFor(map).length;
  const counts = GRENADE_TYPES.map((t) => [t, pageLineupsFor(map).filter((l) => l.type === t).length] as const).filter(([, c]) => c > 0);
  return {
    title: `${name} Lineups for CS2: Smokes, Flashes & Molotovs`,
    description: `${n} ${name} grenade lineups for CS2 (${counts.map(([t, c]) => `${c} ${t === "molotov" ? "molotov" : t === "he" ? "HE" : t}`).join(", ")}) with stand spot, aim angle, landing and a practice command.`,
    path: `/lineups/${map}`,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ map: string }> }): Promise<Metadata> {
  const map = (await params).map as LineupMap;
  if (!LINEUP_PAGE_MAPS.includes(map)) return {};
  const s = seo(map);
  return pageMeta({ title: s.title, description: s.description, path: s.path, modifiedTime: LINEUP_PAGES_UPDATED });
}

export default async function MapLineups({ params }: { params: Promise<{ map: string }> }) {
  const map = (await params).map as LineupMap;
  if (!LINEUP_PAGE_MAPS.includes(map)) notFound();
  const name = LINEUP_MAP_NAME[map];
  const s = seo(map);
  const pages = pageLineupsFor(map);
  const total = LINEUPS.filter((l) => l.map === map).length;
  const hasMapPage = !!getMap(map);
  const faq = [
    { q: `How many ${name} lineups are listed?`, a: `${pages.length} have their own page here: the ones whose author wrote an aiming or standing instruction. The full dataset has ${total} ${name} lineups, all searchable in the lineup finder.` },
    { q: `How do I practise ${name} lineups?`, a: `Open a lineup, copy its setpos/setang command into the console of a private match with sv_cheats 1, and throw. ${hasMapPage ? `The ${name} training page adds a callout quiz and a warm-up routine.` : ""}`.trim() },
  ];
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Lineups", href: "/lineups" }, { name }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Grenade lineups · {name}</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{name} grenade lineups</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{pages.length} {name} lineups with written instructions, each with where to stand, where to aim, where it lands and a console command to practise it. {total > pages.length ? `${total - pages.length} more without notes are in the ` : "Filter them all in the "}<Link href={`/cs2-grenade-lineup-finder?map=${map}`} className="underline">lineup finder</Link>.</p>
        {hasMapPage && <p className="mt-3 flex flex-wrap gap-2"><Link href={`/maps/${map}`} className="btn btn-ghost btn-sm">{name} callouts</Link><Link href={`/maps/${map}/training`} className="btn btn-ghost btn-sm">{name} training</Link></p>}
      </header>
      {GRENADE_TYPES.map((t) => {
        const list = pages.filter((l) => l.type === t);
        if (!list.length) return null;
        return (
          <section key={t} aria-labelledby={`h-${t}`} className="mt-10">
            <h2 id={`h-${t}`} className="text-2xl font-bold">{GRENADE_LABEL[t]} <span className="mono text-base font-normal text-dim">({list.length})</span></h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((l) => (
                <li key={l.id}>
                  <Link href={lineupPath(l)} className="panel panel-hover block h-full p-3">
                    <span className="block break-words font-semibold text-silver">{lineupSeo(l).h1}</span>
                    <span className="mt-1 block text-xs text-mute">{(l.aimNote || l.standNote).slice(0, 90)}{(l.aimNote || l.standNote).length > 90 ? "…" : ""}</span>
                    <span className="mt-1 block text-xs text-dim">{l.jump ? "Jump throw" : "No jump-throw flag"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section className="prose-cs mt-12 max-w-3xl">
        <h2>Frequently asked questions</h2>
        {faq.map((f) => <div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>)}
      </section>
      <div className="mt-8"><Notice>Lineups from <a href={LINEUP_SOURCE.url} rel="noopener nofollow" target="_blank" className="underline">{LINEUP_SOURCE.repo}</a> ({LINEUP_SOURCE.licence}, {LINEUP_SOURCE.copyright}), snapshot {LINEUP_SOURCE.snapshotDate}. Map updates can move a lineup.</Notice></div>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Lineups", path: "/lineups" }, { name, path: s.path }])} />
      <JsonLd data={faqLd(faq)} />
    </div>
  );
}
