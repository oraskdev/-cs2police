import Link from "next/link";
import { abs, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import TrainingHub from "@/components/training/TrainingHub";
import { ACHIEVEMENTS } from "@/lib/training/achievements";
import { TARGETS } from "@/lib/training/daily";
import { getTool } from "@/tools/registry";

const UPDATED = "2026-12-09";
const PATH = "/training";

export const metadata = pageMeta({
  title: "CS2 Training Academy: Daily Aim & Utility Challenges",
  description: "Free CS2 Training Academy: four new daily challenges every UTC day, streaks, personal bests, weekly progress charts and opt-in leaderboards, all in your browser.",
  path: PATH,
});

const TOOLS = ["reaction-time-test", "cs2-aim-trainer", "cs2-callout-trainer", "cs2-recoil-control-trainer", "cs2-spray-pattern-trainer", "cs2-smoke-lineup-trainer", "cs2-flashbang-lineup-trainer", "cs2-grenade-lineup-finder", "aim-accuracy-tracker"];

const FAQ = [
  { q: "When do the daily challenges change?", a: "At 00:00 UTC. Everyone gets the same four challenges on the same UTC day, because the set is picked by a fixed calculation from the date rather than stored anywhere." },
  { q: "Do I need an account?", a: "No. Every drill works signed out and your results are kept in this browser. Signing in with Steam adds account history across devices, stored achievements and the optional leaderboards." },
  { q: "How are cheated or impossible scores handled?", a: "Before a result is saved to an account, the server checks it: reaction times under 80 ms, impossible hit counts, scores that do not match their details and drills finished faster than they can be played are refused and never stored." },
  { q: "Am I on a leaderboard automatically?", a: "No. Leaderboards are opt-in. Nobody is listed unless they switch it on, and leaving removes their entries straight away." },
  { q: "Are the recoil patterns the real CS2 sprays?", a: "No. The recoil and spray drills use illustrative training patterns made by CS2Police, clearly labelled as such, because we found no per-bullet spray data with a clear licence." },
  { q: "Does anything here interact with Counter-Strike 2?", a: "No. Every drill is a web page. Nothing reads the game, sends input to it or runs alongside it, and there are no macros or scripts." },
];

export default function TrainingPage() {
  const tools = TOOLS.map((s) => getTool(s)).filter((t) => t && t.status === "live");
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Training Academy" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Practice · free, in your browser</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 Training Academy</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          Four short daily challenges, the same for everyone each UTC day: a reaction test, a 30-second aim session, a ten-question callout quiz and a recoil drill. Finish them to build a streak, track personal bests and weekly progress, and, if you want, compare results on weekly opt-in leaderboards. Everything runs in your browser and nothing touches the game.
        </p>
      </header>

      <section className="panel mt-8 p-4 md:p-6" aria-label="Daily challenges and progress">
        <TrainingHub />
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          <h2 className="!mt-0">How the daily challenges work</h2>
          <p>Each UTC day has one set of four challenges. The set is chosen by a seeded random generator whose seed is the date itself, so it is identical for every player and can be checked again later without storing anything. The day decides which aim-trainer mode you play, which Active Duty map the callout quiz uses and which illustrative recoil pattern you drill. A challenge counts as done when you record a matching result on that same UTC day.</p>
          <p>Pick a difficulty before you start. Easy only asks you to finish each drill as set. Normal asks for a reaction average of {TARGETS.reactionAvgMs.normal} ms or faster, {TARGETS.aimAccuracy.normal}% aim accuracy, {TARGETS.calloutsCorrect.normal} correct callouts out of ten and a recoil score of {TARGETS.recoilScore.normal}. Hard raises those to {TARGETS.reactionAvgMs.hard} ms, {TARGETS.aimAccuracy.hard}%, {TARGETS.calloutsCorrect.hard} out of ten and {TARGETS.recoilScore.hard}, and the recoil drill must be played on Hard. Reaction times depend on your screen and mouse, so the reaction targets are a personal yardstick rather than a fair comparison between devices.</p>
          <h2>Streaks, personal bests and goals</h2>
          <p>Your training streak is the number of UTC days in a row on which you recorded at least one result. It stays alive until a whole day passes without training, so a streak shown in the morning is not lost just because you have not played yet today. The daily-set streak counts only days on which all four challenges were completed at the difficulty you have selected.</p>
          <p>A personal best is your best result for each drill: the lowest reaction average, or the highest score elsewhere. Weekly and monthly charts count sessions, and trend lines show your last twenty results for each drill you have played at least twice. The weekly goal is a number of sessions you set yourself, counted from Monday 00:00 UTC.</p>
          <h2>Achievements</h2>
          <p>Achievements reward practice and nothing else: {ACHIEVEMENTS.map((a) => a.title.toLowerCase()).join(", ")}. There are no achievements, points or rankings for reporting, looking up or watching other players, and there never will be.</p>
          <h2>Where your results are stored</h2>
          <p>Signed out, results are stored only in this browser’s local storage and you can delete them at any time from this page. Signed in, each finished drill is also sent to your account after the server checks that it is plausible, at most 120 results per hour. Your history is included in the data export on your dashboard and deleted with your account.</p>
          <h2>Frequently asked questions</h2>
          {FAQ.map((f) => (
            <div key={f.q}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </article>
        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Training drills</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {tools.map((t) => (
                <li key={t!.slug}><Link href={`/${t!.slug}`} className="text-blue-2 underline underline-offset-2">{t!.name}</Link><span className="block text-mute">{t!.blurb}</span></li>
              ))}
            </ul>
          </div>
          <div className="panel p-5 text-sm">
            <h2 className="display text-base font-semibold">About this page</h2>
            <p className="mt-2 text-mute">Last reviewed <time dateTime={UPDATED} className="mono text-silver">{UPDATED}</time>. Lineup drills use the MIT-licensed CS2-annotations dataset; recoil drills use illustrative patterns. See the <Link href="/maps" className="underline">map callout guides</Link> to study before the quiz.</p>
          </div>
          <Notice>CS2Police is independent and not affiliated with Valve. No drill connects to, reads from or sends input to Counter-Strike 2.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Training Academy", path: PATH }])} />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", name: "CS2 Training Academy drills", itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t!.name, url: abs(`/${t!.slug}`) })) }} />
    </div>
  );
}
