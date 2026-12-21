import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { PageHead, Card } from "@/components/admin/ui";
import { reportingBuild } from "@/lib/reporting-build";
import { configuredHook, releaseState } from "@/lib/reporting-release";
import { db } from "@/lib/db";
import { ReleaseControl } from "./ReleaseControl";

export const metadata = { title: "Reporting release" };
export default async function ReportingRelease() {
  await adminPage("reporting.release");
  const state = await releaseState();
  const paid = await db.order.count({ where: { product: "enhanced_report", confirmedAt: { not: null } } });
  return <div className="space-y-6">
    <PageHead title="Reporting release" lead="Owner only · 17 reporting corrections across 22 languages" />
    <Card title={reportingBuild === "corrected" ? "Corrections are live" : "Previous reporting version is live"}>
      <p>Reverting restores the earlier pages, purchase flow, monitoring logic and analytics. It also brings back simulated submissions, misleading claims and the old payment consent behavior.</p>
      <p className="my-4 text-mute">Both versions keep existing users, orders, cases, entitlements, articles and the release controls. A deployment cannot undo messages, payments or changes to search results.</p>
      <Link className="underline" href="/admin/finance/orders">Review order history · {paid} confirmed Enhanced Report purchases</Link>
    </Card>
    <Card title="Change the reporting version">
      <ReleaseControl {...state} live={reportingBuild} configured={!!configuredHook()} />
    </Card>
  </div>;
}
