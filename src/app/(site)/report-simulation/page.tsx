import { Suspense } from "react";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { getSetting } from "@/lib/settings";
import { ReportSimulation } from "./ReportSimulation";

const PATH = "/report-simulation";
const TITLE = "CS2 Report Agent";
const DESC = "File a CS2 report. Pick the player, choose a category, and send it from the Report Agent.";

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
        <p className="eyebrow">Report Agent</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-6xl">CS2 Report Agent</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#cdd8ea]">
          Pick the player, choose what you saw, and file the report.
        </p>
      </header>

      <div className="mt-8">
        <Suspense fallback={<p className="text-mute">Loading report…</p>}>
          <ReportSimulation disclaimerTitle={disclaimerTitle} disclaimerBody={disclaimerBody} />
        </Suspense>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report Agent", path: PATH }])} />
    </div>
  );
}
