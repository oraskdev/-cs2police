import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GRENADE_LABEL, LINEUPS, LINEUP_MAP_NAME, LINEUP_SOURCE, SNAPSHOT_COMMIT, type LineupMap } from "@/content/lineups";
import { LINEUP_PAGES_UPDATED, PAGE_LINEUPS, getPageLineup, lineupPath, lineupSeo, pageLineupsFor, setposCommand } from "@/content/lineups/pages";
import { getMap } from "@/content/maps";
import { articleLd, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { CopyButton } from "@/components/client-ui";
import { LineupPlot } from "@/tools/training/LineupPlot";
import { projection, throwDistance } from "@/tools/training/lineups.logic";

export const dynamicParams = false;

export function generateStaticParams() {
  return PAGE_LINEUPS.map((l) => ({ map: l.map, slug: lineupPath(l).split("/").pop()! }));
}

export async function generateMetadata({ params }: { params: Promise<{ map: string; slug: string }> }): Promise<Metadata> {
  const p = await params;
  const l = getPageLineup(p.map, p.slug);
  if (!l) return {};
  const seo = lineupSeo(l);
  return pageMeta({ title: seo.title, description: seo.description, path: seo.path, type: "article", modifiedTime: LINEUP_PAGES_UPDATED });
}

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const TRAINER: Record<string, string> = { smoke: "cs2-smoke-lineup-trainer", flash: "cs2-flashbang-lineup-trainer" };

export default async function LineupPage({ params }: { params: Promise<{ map: string; slug: string }> }) {
  const p = await params;
  const l = getPageLineup(p.map, p.slug);
  if (!l) notFound();
  const seo = lineupSeo(l);
  const mapName = LINEUP_MAP_NAME[l.map as LineupMap];
  const hasMapPage = !!getMap(l.map);
  const proj = projection(LINEUPS.filter((x) => x.map === l.map));
  // Rotate through the map instead of pointing every detail page at the first entries.
  const entries = pageLineupsFor(l.map);
  const index = entries.findIndex((x) => x.id === l.id);
  const siblings = [...entries.slice(index + 1), ...entries.slice(0, index)];
  const sameTarget = siblings.filter((x) => Math.hypot(x.land[0] - l.land[0], x.land[1] - l.land[1]) < 300).slice(0, 6);
  const sameType = siblings.filter((x) => x.type === l.type && !sameTarget.includes(x)).slice(0, 8);
  const cmd = setposCommand(l);
  const dist = throwDistance(l);
  const trainer = TRAINER[l.type];
  const faq = [
    { q: `How do I throw the ${l.name.trim()} lineup?`, a: `Stand at the recorded spot${l.standNote ? ` (${l.standNote.replace(/setpos\s+[-\d.\s]+/gi, "").trim() || "see the coordinates"})` : ""}, aim at the recorded angle${l.aimNote ? ` (${l.aimNote})` : ""} and ${l.jump ? "use a jump throw" : "throw it as described; the author did not flag it as a jump throw"}. It lands about ${fmt(dist)} units away.` },
    { q: "How can I practise this lineup in CS2?", a: `Start a private match with cheats enabled (sv_cheats 1), then paste the setpos/setang command from this page into the console to stand at the spot facing the recorded angle. ${l.jump ? "Use a jump-throw bind so the release timing is the same every time." : ""}`.trim() },
    { q: "Where does this lineup come from?", a: `From the ${LINEUP_SOURCE.repo} project (${LINEUP_SOURCE.licence} licence), which records lineups in-game with CS2's annotation tool. We show its positions and notes as published; we have not re-tested every lineup after each map update.` },
  ];

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Lineups", href: "/lineups" }, { name: mapName, href: `/lineups/${l.map}` }, { name: l.name.trim() }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{mapName} · {GRENADE_LABEL[l.type]} lineup</p>
        <h1 className="mt-2 break-words text-3xl font-bold leading-tight md:text-[2.4rem]">{seo.h1}</h1>
        <p className="mt-3 flex flex-wrap gap-2">
          <span className="badge badge-blue">{GRENADE_LABEL[l.type]}</span>
          <span className="badge">{l.jump ? "Jump throw" : "No jump-throw flag"}</span>
          <span className="badge">≈ {fmt(dist)} units</span>
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="plot-h" className="min-w-0">
          <h2 id="plot-h" className="sr-only">Throw plot</h2>
          <LineupPlot proj={proj} all={LINEUPS.filter((x) => x.map === l.map && x.type === l.type)} selected={l} label={`Top-down plot of ${mapName} ${GRENADE_LABEL[l.type].toLowerCase()} lineups. This lineup is thrown from the blue dot to the yellow circle.`} />
          <p className="hint">Relative positions from the dataset&apos;s own coordinates, not a map image. Grey dots are the landing spots of other {GRENADE_LABEL[l.type].toLowerCase()} lineups on {mapName}.</p>
        </section>
        <section aria-labelledby="steps-h" className="min-w-0">
          <h2 id="steps-h" className="text-2xl font-bold">How to throw it</h2>
          <ol className="mt-3 space-y-3 text-[#cdd8ea]">
            <li><strong className="text-silver">1. Stand.</strong> {l.standNote.replace(/setpos\s+[-\d.\s]+/gi, "").trim() || "No extra note from the author; use the coordinates or the practice command."} <span className="mono block text-xs text-dim">x {fmt(l.stand[0])}, y {fmt(l.stand[1])}, z {fmt(l.stand[2])}</span></li>
            <li><strong className="text-silver">2. Aim.</strong> {l.aimNote || "No aim note from the author; the practice command sets the recorded view angle."} <span className="mono block text-xs text-dim">pitch {fmt(l.aim[0])}°, yaw {fmt(l.aim[1])}°</span></li>
            <li><strong className="text-silver">3. Throw.</strong> {l.jump ? "Jump throw (jump and release at the same moment; a bind makes it consistent)." : "The author did not flag a jump throw; follow the aim note for the throw type."}</li>
            <li><strong className="text-silver">4. Landing.</strong> About {fmt(dist)} units from where you stand{l.radius ? `, inside a ${l.radius}-unit target circle` : ""}. <span className="mono block text-xs text-dim">x {fmt(l.land[0])}, y {fmt(l.land[1])}, z {fmt(l.land[2])}</span></li>
          </ol>
          <div className="panel mt-5 p-4">
            <h3 className="display text-base font-semibold">Practice command</h3>
            <p className="mt-1 text-sm text-mute">Private match with <code>sv_cheats 1</code> only. Teleports you to the spot facing the recorded angle.</p>
            <pre className="mono mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-[#0a121f] p-3 text-xs text-silver">{cmd}</pre>
            <div className="mt-2"><CopyButton value={cmd} label="Copy command" /></div>
          </div>
        </section>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          {sameTarget.length > 0 && (
            <section aria-labelledby="near-h">
              <h2 id="near-h" className="text-2xl font-bold">Other lineups landing nearby</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {sameTarget.map((x) => <li key={x.id}><Link href={lineupPath(x)} className="panel panel-hover block p-3 text-sm"><span className="font-semibold text-silver">{lineupSeo(x).h1}</span><span className="block text-xs text-dim">{GRENADE_LABEL[x.type]}{x.jump ? " · jump throw" : ""}</span></Link></li>)}
              </ul>
            </section>
          )}
          {sameType.length > 0 && (
            <section aria-labelledby="more-h" className="mt-10">
              <h2 id="more-h" className="text-2xl font-bold">More {GRENADE_LABEL[l.type].toLowerCase()} lineups on {mapName}</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {sameType.map((x) => <li key={x.id}><Link href={lineupPath(x)} className="text-blue-2 underline underline-offset-2">{lineupSeo(x).h1}</Link></li>)}
              </ul>
              <p className="mt-3 text-sm"><Link href={`/lineups/${l.map}`} className="text-blue-2 underline underline-offset-2">All {mapName} lineups</Link></p>
            </section>
          )}
          <section className="prose-cs mt-10">
            <h2>Frequently asked questions</h2>
            <div className="not-prose">
              {faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}
            </div>
          </section>
        </article>
        <aside className="space-y-6">
          <div className="panel p-5 text-sm">
            <h2 className="display text-base font-semibold">Practise and learn</h2>
            <ul className="mt-3 space-y-2">
              <li><Link href={`/cs2-grenade-lineup-finder?map=${l.map}&type=${l.type}`} className="text-blue-2 underline underline-offset-2">Grenade lineup finder</Link><span className="block text-mute">Filter every lineup on {mapName}.</span></li>
              {trainer && <li><Link href={`/${trainer}?map=${l.map}`} className="text-blue-2 underline underline-offset-2">{GRENADE_LABEL[l.type]} lineup quiz</Link><span className="block text-mute">Test yourself on {mapName}.</span></li>}
              {hasMapPage && <li><Link href={`/maps/${l.map}/training`} className="text-blue-2 underline underline-offset-2">{mapName} training</Link><span className="block text-mute">Callout quiz, utility and warm-up.</span></li>}
              {hasMapPage && <li><Link href={`/maps/${l.map}`} className="text-blue-2 underline underline-offset-2">{mapName} callouts</Link></li>}
              <li><Link href="/cs2-practice-config-generator" className="text-blue-2 underline underline-offset-2">Practice config generator</Link><span className="block text-mute">Trajectory preview and infinite ammo.</span></li>
            </ul>
          </div>
          <div className="panel p-5 text-sm">
            <h2 className="display text-base font-semibold">Source</h2>
            <p className="mt-2 text-mute">Lineup by the <a href={LINEUP_SOURCE.url} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2">{LINEUP_SOURCE.repo}</a> project, {LINEUP_SOURCE.copyright}, {LINEUP_SOURCE.licence} licence. Snapshot <span className="mono">{SNAPSHOT_COMMIT.slice(0, 7)}</span> taken <time dateTime={LINEUP_SOURCE.snapshotDate} className="mono">{LINEUP_SOURCE.snapshotDate}</time>. Try it in-game with the author&apos;s <a href={LINEUP_SOURCE.workshop} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2">Steam Workshop guides</a>.</p>
          </div>
          <Notice>Map updates can move a lineup. CS2Police is independent and not affiliated with Valve; no game images are used.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Lineups", path: "/lineups" }, { name: mapName, path: `/lineups/${l.map}` }, { name: l.name.trim(), path: seo.path }])} />
      <JsonLd data={articleLd({ title: seo.title, description: seo.description, path: seo.path, published: LINEUP_PAGES_UPDATED, modified: LINEUP_PAGES_UPDATED })} />
      <JsonLd data={faqLd(faq)} />
    </div>
  );
}
