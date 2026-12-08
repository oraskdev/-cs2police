import { Suspense } from "react";
import { pageMeta, breadcrumbLd, faqLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { getSetting } from "@/lib/settings";
import { ReportSimulation } from "./ReportSimulation";

const PATH = "/report-now";
const TITLE = "Report a CS2 Player";
const DESC = "Report a CS2 player for cheating, griefing or abusive chat. Paste a Steam profile or SteamID, choose the reason, and file it with the CS2 Report Agent.";
const FAQ = [
  { q: "How do I report a CS2 player?", a: "Paste the Steam profile URL or SteamID, choose the reason you saw, and file the report. Reasons match the ones Counter-Strike 2 uses: aim hacking, wall hacking, other cheating, griefing and abusive communication." },
  { q: "Can I report someone with only a SteamID?", a: "Yes. A 17-digit SteamID64, a profiles link, or a steamcommunity.com/id link all work. The page looks up the public name before you file." },
  { q: "Does CS2Police ban the player?", a: "Valve is the one that issues a ban. A mass report is the stronger option because it repeats the case and then watches the public ban record for 90 days. We notify you if a ban appears in that window." },
];

export const revalidate = 15;
export const metadata = pageMeta({ title: TITLE, description: DESC, path: PATH });

export default async function Page() {
  const [disclaimerTitle, disclaimerBody] = await Promise.all([
    getSetting("copy.report_disclaimer_title"),
    getSetting("copy.report_disclaimer_body"),
  ]);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Report Agent" }]} />
      <header className="mt-5">
        <p className="eyebrow">CS2 Report Agent</p>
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

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report a CS2 player", path: PATH }])} />
      <JsonLd data={faqLd(FAQ)} />
    </div>
  );
}
