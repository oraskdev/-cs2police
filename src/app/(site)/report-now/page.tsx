import { Suspense } from "react";
import Link from "next/link";
import { pageMeta, breadcrumbLd, faqLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { getSetting } from "@/lib/settings";
import { ReportSimulation } from "./ReportSimulation";
import { withAlternates } from "@/lib/i18n-seo";

const PATH = "/report-now";
const TITLE = "Free CS2 Report Tool — Counter-Strike 2 Reporting";
const DESC = "Free CS2 report preparation tool: check a Steam profile or SteamID, choose a category, and learn how to report suspected cheating or griefing in Steam.";
const FAQ = [
  { q: "Is the CS2 report tool free?", a: "Public profile checks and the report preparation interface are free. You can submit a report yourself for free through the official Steam or in-game reporting interface. Optional paid services are separate, and a locally generated reference does not verify Steam submission." },
  { q: "How do I report a CS2 player?", a: "Use the CS2 report tool to check the Steam profile and choose the category that matches what you personally observed. Submit an accurate report from the in-game scoreboard or the official Steam profile." },
  { q: "Can I report someone with only a SteamID?", a: "The profile checker accepts a SteamID64, a steamcommunity.com/profiles link or a custom Steam profile URL. Check the returned public profile to make sure you have the right account." },
  { q: "Can a CS2 reporting website guarantee a ban?", a: "No. Only Valve or the relevant game or server operator can issue a ban. A reference shown on a third-party site is not proof that Steam received or reviewed a report." },
  { q: "Which CS2 cheater reporting category should I use?", a: "Choose the category that best describes what you saw: aim hacking, wall hacking, other cheating, griefing or abusive communication. Do not report players solely because of account age, profile privacy or past bans." },
  { q: "What is the difference between a CS2 report tool and a report bot?", a: "A report preparation tool helps you identify the correct public profile and organize a factual report. Automated report bots send repeated or coordinated reports. Report volume is not proof of cheating or a guaranteed route to a ban." },

];

export const revalidate = 15;
// Reviewed translations join the hreflang cluster (spec section 30); unchanged while none are reviewed.
export const generateMetadata = () => withAlternates(pageMeta({ title: TITLE, description: DESC, path: PATH }), PATH);

export default async function Page() {
  const [disclaimerTitle, disclaimerBody] = await Promise.all([
    getSetting("copy.report_disclaimer_title"),
    getSetting("copy.report_disclaimer_body"),
  ]);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Report Agent" }]} />
      <header className="mt-5">
        <p className="eyebrow">Free CS2 report preparation tool</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-6xl">Report a CS2 player</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#cdd8ea]">
          Pick the player, choose what you saw, and file the report. Mass Report is the stronger option when you want the case saved and a 90-day ban follow-up.
        </p>
      </header>

      <div className="mt-8">
        <Suspense fallback={<p className="text-mute">Loading report…</p>}>
          <ReportSimulation disclaimerTitle={disclaimerTitle} disclaimerBody={disclaimerBody} />
        </Suspense>
      </div>

      <section className="mt-12 max-w-3xl" aria-labelledby="reporting-faq">
        <h2 id="reporting-faq" className="text-2xl font-bold">CS2 reporting: frequently asked questions</h2>
        <p className="mt-3 text-sm leading-relaxed text-mute">For Counter-Strike 2 and former CS:GO players, accurate reporting starts with the right Steam account and a factual description of what happened. Follow the <Link href="/guides/how-to-report-a-cheater-in-cs2" className="text-blue-2 underline">CS2 cheater reporting guide</Link> for official submission steps, or read <Link href="/cs2-report-bot" className="text-blue-2 underline">how CS2 report bots and mass reports differ</Link>.</p>
        <div className="mt-5">{FAQ.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
      </section>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report a CS2 player", path: PATH }])} />
      <JsonLd data={faqLd(FAQ)} />
    </div>
  );
}
