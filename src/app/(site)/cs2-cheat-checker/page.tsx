import { DemoWalkthrough } from "@/components/DemoWalkthrough";
import { DemoDownloadGuide } from "@/components/DemoDownloadGuide";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { Crumbs } from "@/components/ui";
import { env } from "@/lib/env";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";

const path = "/cs2-cheat-checker";
const title = "Free CS2 demo cheat checker";
const description = "Upload a Counter-Strike 2 demo to CS2Police for free AI review. Check a player’s unusual kills by round and replay tick in a private report.";
export const metadata = pageMeta({ path, title, description });
const questions = [
  { q: "Is the CS2Police demo checker free?", a: "Yes. Sign in and upload your own match demo. There is no subscription, card, credit purchase or per-player fee. Upload size and daily limits are shown before you choose a file." },
  { q: "What does the AI check?", a: "A nearest-neighbour model compares each player with others in that match. It looks for repeated kills through smoke or surfaces, or while blinded, and headshots under those conditions. Where angle data is available it also highlights turns of at least 35 degrees in four ticks ending in a headshot. Each player’s percentage shows the share of firearm kills with review signals, counted once per kill. It cannot estimate guilt." },
  { q: "Does a flag prove someone cheated?", a: "No. Sound cues, common angles, team calls and luck can explain a kill. The tool cannot see installed software, read intent or rule out cheating. It never issues a ban or submits a report." },
  { q: "Why did I get an inconclusive result?", a: "For a comparison, at least six identifiable players including your selection need ten rounds and eight firearm kills each. You can still see a percentage in a short match. No firearm kills or incomplete player records can leave that figure unavailable." },
  { q: "Who can see my results?", a: "The site processes your upload on its server and keeps the match statistics in your account. The model runs in your browser on those statistics. Your report stays private and you can delete it." },
];
export default function Page() {
  return <div className="container-x py-8">
    <Crumbs items={[{ name: "Home", href: "/" }, { name: title }]} />
    <section className="panel mt-6 grid items-center gap-6 p-4 sm:p-6 lg:grid-cols-2 lg:gap-8 lg:p-10">
      <div>
        <p className="eyebrow">CS2Police · Free AI demo analysis</p>
        <h1 className="mt-3 text-4xl font-bold md:text-5xl">{title}</h1>
        <p className="my-5 text-lg text-mute">{description}</p>
        <Link className="btn btn-primary" href="/match-review/demos">Upload a demo for free</Link>
        <p className="hint mt-3">Sign-in required · No card · No automatic accusations</p>
      </div>
      <DemoWalkthrough />
      <div className="border-t border-line pt-5 lg:col-span-2">
        <h2 className="text-xl font-bold">How to check a player</h2>
        <ol className="mt-4 grid list-decimal gap-4 pl-5 text-mute marker:font-bold marker:text-blue-2 lg:grid-cols-3 lg:gap-10">
          <li><a href="#download-demo" className="text-blue-2 underline">Download and locate your CS2 demo</a> using the steps below.</li>
          <li>Upload your .dem, .dem.gz or .dem.bz2 file. Open the analysis and expand any player on the roster.</li>
          <li>Select a round in the report. In the replay, jump to the listed tick and watch the seconds before the kill from the player’s perspective.</li>
        </ol>
      </div>
    </section>
    <DemoDownloadGuide />
    <section className="mx-auto max-w-3xl py-10">
      <h2 className="text-2xl font-bold">Reading the evidence</h2>
      <p className="mt-3 text-mute">Each kill shows the round, elapsed time and tick. When recorded, the review includes teammate damage, gunfire, possible sound cues, penetration, spray patterns, horizontal pre-aim and the interval from alignment to firing. It cannot establish when an opponent became visible or which sounds the shooter heard.</p>
      <p className="mt-3 text-mute">For example, a player spraying through a smoke after hearing a reload may already know where to aim. Check the radar, teammate vision and sound before deciding what a clip shows.</p>
      {questions.map(({q,a}) => <div className="mt-6" key={q}><h3 className="text-lg font-bold">{q}</h3><p className="mt-1 text-mute">{a}</p></div>)}
      <h2 className="mt-8 text-2xl font-bold">From replay to a private report</h2>
      <p className="mt-3 text-mute">Above 50% flagged firearm kills, expand the player to open an editable draft. Check the evidence even if the score is high. One unusual kill out of one is 100%, which tells you very little. Steam targets are encrypted for 24 hours and removed by hourly cleanup. Older analyses and bots may have no link.</p>
      <p className="mt-3"><Link href="/report-now" className="text-blue-2 underline">Verify a Steam profile</Link> or use the <Link href="/chrome-extension" className="text-blue-2 underline">free Chrome report helper</Link>. Only you can submit a report in Steam.</p>
      <Link href="/guides/how-to-review-your-own-cs2-demos" className="mt-6 inline-block text-blue-2 underline">Read the CS2 demo review guide</Link>
    </section>
    <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: title, path }])} />
    <JsonLd data={faqLd(questions)} />
    <JsonLd data={{ "@context": "https://schema.org", "@type": "WebApplication", name: "CS2Police Free CS2 Demo Cheat Checker",
      description, url: env.origin + path, applicationCategory: "GameApplication", operatingSystem: "Web browser",
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }} />
  </div>;
}
