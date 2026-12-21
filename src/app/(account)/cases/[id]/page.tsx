import { notFound } from "next/navigation";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { db } from "@/lib/db";
import { viewCase } from "@/lib/cases";
import { flag, getSetting } from "@/lib/settings";
import { Crumbs, Notice } from "@/components/ui";
import { SubmitSteps } from "@/tools/steam/SubmitSteps";
import { CaseActions } from "@/components/account/CaseActions";

export const metadata = { title: "Private case" };

export default async function CasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ existing?: string }> }) {
  const { id } = await params;
  const { user } = await pageUser(`/cases/${id}`);
  // Object-level check: the case must belong to the signed-in user.
  const row = await db.case.findFirst({ where: { publicId: id, reporterId: user.id, removedAt: null } });
  if (!row) notFound();
  const c = viewCase(row);
  const [premium, cents, watched] = await Promise.all([flag("flag.premium_checkout"), getSetting("price.enhanced_report_cents"), db.watchlistItem.findUnique({ where: { userId_targetSteamId: { userId: user.id, targetSteamId: c.targetSteamId } } })]);
  const fmt = (s: string) => new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
  const tone = c.status === "PREPARED" ? "badge-blue" : c.status === "USER_MARKED_SUBMITTED" ? "badge-ok" : "";
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Dashboard", href: "/dashboard" }, { name: c.publicId }]} />
      {(await searchParams).existing && <div className="mt-4"><Notice title="You already have a recent case for this player">We opened your existing case instead of creating a duplicate.</Notice></div>}
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Private case{c.enhanced ? " · Enhanced Report" : ""}</p>
          <h1 className="mono mt-1 text-3xl font-bold md:text-4xl">{c.publicId}</h1>
        </div>
        <span className={`badge ${tone} !whitespace-normal`}>Status: {c.statusLabel}</span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="panel p-5" aria-labelledby="det-h">
            <h2 id="det-h" className="text-xl font-bold">Case details</h2>
            <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-dim">Player</dt><dd className="break-words text-silver">{c.targetName ?? "Unknown"} · <Link className="mono text-blue-2 underline underline-offset-2" href={`/lookup/${c.targetSteamId}`}>{c.targetSteamId}</Link></dd></div>
              <div><dt className="text-dim">Prepared</dt><dd className="text-silver">{fmt(c.createdAt)}</dd></div>
              <div><dt className="text-dim">Reason you selected</dt><dd className="text-silver">{c.reasonLabel}</dd></div>
              {c.submittedMarkedAt && <div><dt className="text-dim">You marked it submitted</dt><dd className="text-silver">{fmt(c.submittedMarkedAt)}</dd></div>}
              <div className="sm:col-span-2"><dt className="text-dim">Match context</dt><dd className="break-words text-silver">{c.matchContext ?? <span className="text-mute">Not provided</span>}</dd></div>
              <div className="sm:col-span-2"><dt className="text-dim">Your notes</dt><dd className="whitespace-pre-wrap break-words text-silver">{c.evidence ?? <span className="text-mute">{c.evidenceExpiresAt ? "Removed after the retention period" : "Not provided"}</span>}</dd>{c.evidence && c.evidenceExpiresAt && <p className="hint">Stored encrypted. Automatically removed on {fmt(c.evidenceExpiresAt)}.</p>}</div>
            </dl>
          </section>

          <section className="panel p-5" aria-labelledby="sub-h">
            <h2 id="sub-h" className="text-xl font-bold">Submit the report yourself</h2>
            <p className="mb-4 mt-1 text-sm text-mute">Nothing has been sent to Valve. Only you can submit a report, from your own Steam account.</p>
            <SubmitSteps steamId={c.targetSteamId} />
          </section>
        </div>

        <aside className="space-y-4">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Actions</h2>
            <CaseActions id={c.publicId} status={c.status} steamId={c.targetSteamId} watched={!!watched} />
          </div>
          {!c.enhanced && (
            <div className="panel p-5">
              <h2 className="display text-base font-semibold">Enhanced Report</h2>
              <p className="mt-2 text-sm text-mute">A deeper public-account summary, structured evidence sections, a downloadable private case file and {await getSetting("premium.monitoring_days")} days of monitoring of public ban records. It does not change how Valve treats your report.</p>
              {premium ? <Link href={`/checkout?case=${c.publicId}`} className="btn btn-primary mt-3 w-full" rel="nofollow">Get Enhanced Report — ${(cents / 100).toFixed(2)}</Link> : <p className="mt-3 rounded-lg border border-dashed border-line-2 p-3 text-sm text-mute">Not on sale yet. Payments are switched off until launch approval is complete.</p>}
            </div>
          )}
          {c.enhanced && (
            <div className="panel p-5">
              <h2 className="display text-base font-semibold">Enhanced Report</h2>
              <p className="mt-2 text-sm text-mute">Your deliverables are ready.</p>
              <Link href={`/cases/${c.publicId}/enhanced`} className="btn btn-primary mt-3 w-full">Open Enhanced Report</Link>
              <a href={`/api/cases/${c.publicId}/summary`} className="btn btn-ghost mt-2 w-full">Download case summary</a>
            </div>
          )}
          <Notice>“Submitted” reflects what you told us. CS2Police has no way to confirm a report with Valve and never shows a Valve-confirmed status.</Notice>
        </aside>
      </div>
    </div>
  );
}
