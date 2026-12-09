import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MAPS, getMap } from "@/content/maps";
import { GRENADE_LABEL, GRENADE_TYPES, LINEUPS, quizMaps } from "@/content/lineups";
import { lineupPath, lineupSeo, pageLineupsFor } from "@/content/lineups/pages";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { CalloutQuiz } from "@/tools/practice/CalloutTrainer";
import LineupTrainer from "@/tools/training/LineupTrainer";
import WarmupRoutine, { type WarmupStep } from "@/components/training/WarmupRoutine";

export const dynamicParams = false;
const UPDATED = "2026-12-09";

export function generateStaticParams() {
  return MAPS.map((m) => ({ map: m.slug }));
}

function seo(slug: string) {
  const m = getMap(slug)!;
  const lineups = pageLineupsFor(slug).length;
  return {
    title: `${m.name} Training: CS2 Callout Quiz, Lineups & Warm-up`,
    description: lineups
      ? `Train ${m.name} in your browser: a ${m.callouts.length}-callout quiz, ${lineups} grenade lineups with practice commands and a timed warm-up routine for CS2.`
      : `Train ${m.name} in your browser: a quiz on all ${m.callouts.length} ${m.name} callouts, map routes to walk in a private match and a timed CS2 warm-up routine.`,
    path: `/maps/${slug}/training`,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ map: string }> }): Promise<Metadata> {
  const slug = (await params).map;
  if (!getMap(slug)) return {};
  const s = seo(slug);
  return pageMeta({ title: s.title, description: s.description, path: s.path, modifiedTime: UPDATED });
}

export default async function MapTraining({ params }: { params: Promise<{ map: string }> }) {
  const slug = (await params).map;
  const m = getMap(slug);
  if (!m) notFound();
  const s = seo(slug);
  const pages = pageLineupsFor(slug);
  const allCount = LINEUPS.filter((l) => l.map === slug).length;
  const smokeQuiz = quizMaps("smoke").includes(slug);
  const flashQuiz = quizMaps("flash").includes(slug);
  const firstSmokes = pages.filter((l) => l.type === "smoke").slice(0, 4);
  const steps: WarmupStep[] = [
    { id: "aim", title: "Aim warm-up", minutes: 5, detail: "Flick and track in the browser aim trainer, or play deathmatch in the game. Keep it light: the goal is to wake your hands up, not to set records.", href: "/cs2-aim-trainer", linkLabel: "Open the aim trainer" },
    { id: "callouts", title: `${m.name} callout quiz`, minutes: 3, detail: `Ten questions from the quiz above. Say each callout out loud as you answer; it is what your team will hear.`, href: "#callout-quiz", linkLabel: "Go to the callout quiz" },
    { id: "routes", title: "Walk the routes", minutes: 5, detail: `Open a private match on ${m.name} (console: map ${m.file}) and walk from each spawn to both sites, naming each callout you pass. The practice config generator sets up long rounds, infinite ammo and grenade trajectory preview.`, href: "/cs2-practice-config-generator", linkLabel: "Practice config generator" },
    ...(firstSmokes.length
      ? [{ id: "utility", title: "Throw your utility", minutes: 8, detail: `In the same private match, throw at least three lineups: ${firstSmokes.map((l) => l.name.trim()).join(", ")}. Each lineup page has a setpos command that puts you on the spot.`, href: lineupPath(firstSmokes[0]), linkLabel: `Start with ${firstSmokes[0].name.trim()}` }]
      : [{ id: "utility", title: "Plan your utility", minutes: 8, detail: `Our lineup dataset has no ${m.name} lineups yet, so use this block to practise the smokes and flashes your team already uses, with grenade trajectory preview switched on in the practice config.` }]),
    ...(smokeQuiz ? [{ id: "lineup-quiz", title: "Lineup quiz", minutes: 3, detail: `Name five ${m.name} smoke lineups from their throw plot in the quiz below.`, href: "#lineup-quiz", linkLabel: "Go to the lineup quiz" }] : []),
  ];
  const faq = [
    { q: `What is the fastest way to learn ${m.name} callouts?`, a: `Study the labelled schematic on the ${m.name} callouts page once, then take the quiz here until you score ten out of ten twice in a row. Short daily sessions work better than one long one.` },
    { q: `Does the ${m.name} training save my progress?`, a: "The warm-up checklist is saved in this browser for the current day. Quiz results are saved to your Training Academy history in this browser and, if you are signed in, to your account." },
    { q: `Are there ${m.name} grenade lineups?`, a: pages.length ? `Yes. ${pages.length} ${m.name} lineups with written instructions have their own pages, and ${allCount} are in the lineup finder.` : `Not yet. The open dataset we use has no ${m.name} lineups, so we list none rather than invent them.` },
  ];

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Maps", href: "/maps" }, { name: m.name, href: `/maps/${slug}` }, { name: "Training" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Map training · {m.name}</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{m.name} training</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">Everything to practise {m.name} in one place: a quiz on all {m.callouts.length} callouts, {pages.length ? `${pages.length} grenade lineups with practice commands` : "a plan for your own utility"}{smokeQuiz ? ", a smoke lineup quiz" : ""} and a timed warm-up routine. It all runs in your browser and nothing connects to the game.</p>
        <p className="mt-3 flex flex-wrap gap-2"><Link href={`/maps/${slug}`} className="btn btn-ghost btn-sm">{m.name} callouts</Link>{pages.length > 0 && <Link href={`/lineups/${slug}`} className="btn btn-ghost btn-sm">{m.name} lineups</Link>}<Link href="/training" className="btn btn-ghost btn-sm">Training Academy</Link></p>
      </header>

      <section id="callout-quiz" aria-labelledby="cq-h" className="mt-10 scroll-mt-24">
        <h2 id="cq-h" className="text-2xl font-bold">{m.name} callout quiz</h2>
        <p className="mt-2 text-mute">One zone of the {m.name} schematic lights up at a time; pick its name from four options.</p>
        <div className="panel mt-4 p-4 md:p-6"><CalloutQuiz fixedMap={slug} /></div>
      </section>

      {smokeQuiz && (
        <section id="lineup-quiz" aria-labelledby="lq-h" className="mt-12 scroll-mt-24">
          <h2 id="lq-h" className="text-2xl font-bold">{m.name} smoke lineup quiz</h2>
          <p className="mt-2 text-mute">Browse the {m.name} smokes, then switch to quiz mode and name each lineup from its throw plot.{flashQuiz ? <> There is also a <Link href={`/cs2-flashbang-lineup-trainer?map=${slug}`} className="underline">{m.name} flashbang quiz</Link>.</> : null}</p>
          <div className="panel mt-4 p-4 md:p-6"><LineupTrainer type="smoke" fixedMap={slug} /></div>
        </section>
      )}

      <section aria-labelledby="ut-h" className="mt-12">
        <h2 id="ut-h" className="text-2xl font-bold">{m.name} utility</h2>
        {pages.length ? (
          <>
            <p className="mt-2 text-mute">Lineups with written instructions from the open CS2-annotations dataset, grouped by grenade.</p>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              {GRENADE_TYPES.map((t) => {
                const list = pages.filter((l) => l.type === t);
                if (!list.length) return null;
                return (
                  <div key={t} className="panel p-4">
                    <h3 className="display text-lg font-semibold">{GRENADE_LABEL[t]} <span className="mono text-sm font-normal text-dim">({list.length})</span></h3>
                    <ul className="mt-2 space-y-1 text-sm">
                      {list.slice(0, 8).map((l) => <li key={l.id}><Link href={lineupPath(l)} className="text-blue-2 underline underline-offset-2">{lineupSeo(l).h1}</Link>{l.jump ? <span className="text-dim"> · jump throw</span> : null}</li>)}
                    </ul>
                    {list.length > 8 && <p className="mt-2 text-sm"><Link href={`/lineups/${slug}`} className="text-blue-2 underline underline-offset-2">All {list.length} {GRENADE_LABEL[t].toLowerCase()} lineups</Link></p>}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="mt-2 text-[#cdd8ea]">The open lineup dataset we use has no {m.name} lineups yet, and we do not publish lineups we cannot source. Use the <Link href="/cs2-practice-config-generator" className="underline">practice config</Link> with grenade trajectory preview to work out your own, and the <Link href="/guides/cs2-utility-basics" className="underline">utility basics guide</Link> for what each grenade is for.</p>
        )}
      </section>

      <section aria-labelledby="wu-h" className="mt-12">
        <h2 id="wu-h" className="text-2xl font-bold">{m.name} warm-up routine</h2>
        <p className="mt-2 text-mute">Tick steps off as you go, or start a step&apos;s timer and it ticks itself off when time is up.</p>
        <div className="mt-4"><WarmupRoutine mapSlug={slug} steps={steps} /></div>
      </section>

      <section className="prose-cs mt-12 max-w-3xl">
        <h2>Frequently asked questions</h2>
        {faq.map((f) => <div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>)}
      </section>
      <div className="mt-8"><Notice>Original schematic, not to scale; lineups from the MIT-licensed CS2-annotations project. CS2Police is independent and not affiliated with Valve.</Notice></div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Maps", path: "/maps" }, { name: m.name, path: `/maps/${slug}` }, { name: "Training", path: s.path }])} />
      <JsonLd data={faqLd(faq)} />
    </div>
  );
}
