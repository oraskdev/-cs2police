import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ReportSimulation } from "./ReportSimulation";

const PATH = "/report-simulation";
const TITLE = "CS2 Report Simulation";
const DESC = "Practice organizing a CS2 report. This is a simulation only — nothing is sent to Valve or Steam.";

export const metadata = pageMeta({ title: TITLE, description: DESC, path: PATH });

export default function Page() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Report Simulation" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Simulation</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 Report Simulation</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          Organize a report and see how the flow works. Nothing is submitted to Valve.
        </p>
      </header>

      <div className="mt-8 max-w-2xl">
        <ReportSimulation />
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report Simulation", path: PATH }])} />
    </div>
  );
}
