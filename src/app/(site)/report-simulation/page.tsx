import { Suspense } from "react";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ReportSimulation } from "./ReportSimulation";

const PATH = "/report-simulation";
const TITLE = "CS2 Report Agent";
const DESC = "Organize a CS2 report with the Report Agent. Nothing is submitted to Valve or Steam.";

export const metadata = pageMeta({ title: TITLE, description: DESC, path: PATH });

export default function Page() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Report Agent" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Report Agent</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 Report Agent</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          Organize a report and see how the flow works. Nothing is submitted to Valve.
        </p>
      </header>

      <div className="mt-8 max-w-2xl">
        <Suspense fallback={<p className="text-mute">Loading report…</p>}>
          <ReportSimulation />
        </Suspense>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report Agent", path: PATH }])} />
    </div>
  );
}
