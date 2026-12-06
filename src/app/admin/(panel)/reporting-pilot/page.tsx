import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { mfaFresh } from "@/lib/session";
import { ReportingPilot } from "@/components/admin/ReportingPilot";

export const metadata = { title: "Reporting authorization sandbox" };
export default async function ReportingPilotPage() {
  const auth = await adminPage("settings.read");
  if (process.env.REPORTING_PILOT_ENABLED !== "1" || auth.user.role !== "OWNER" || !auth.user.isSuperAdmin) notFound();
  return <section className="max-w-3xl space-y-4">
    <h1 className="text-2xl font-bold">Reporting authorization sandbox</h1>
    <p className="rounded-xl border border-line p-4">Simulation only. No Steam credentials are collected, no real player is targeted, and no report leaves CS2Police.</p>
    {!auth.user.totpEnabledAt || !mfaFresh(auth.session)
      ? <p>Enable and verify two-factor authentication in Admin Security to access the sandbox.</p>
      : <ReportingPilot />}
  </section>;
}
