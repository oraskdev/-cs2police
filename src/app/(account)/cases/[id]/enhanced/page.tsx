import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { pageUser } from "@/lib/guard";
import { db } from "@/lib/db";
import { flag } from "@/lib/settings";
import { buildEnhancedReport, EVIDENCE_CATEGORIES, EVIDENCE_MAX_ITEMS, readEvidenceItems, type Datum } from "@/lib/enhanced";
import { Crumbs, Notice } from "@/components/ui";
import { EvidenceOrganizer } from "@/components/account/EvidenceOrganizer";
import { MonitorToggle } from "@/components/account/MonitorToggle";

export const metadata = { title: "Enhanced Report" };

const fmtDT = (d: string | Date) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
const fmtD = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });
const hours = (min: number) => `${(min / 60).toLocaleString("en-GB", { maximumFractionDigits: 1 })} h`;

const NOT_SHARED = <span className="text-mute">Not shared by this profile</span>;
const UNAVAILABLE = <span className="text-mute">Unavailable</span>;
function show<T>(d: Datum<T>, fmt: (v: T) => ReactNode): ReactNode {
  return d.state === "ok" ? fmt(d.value) : d.state === "not_shared" ? NOT_SHARED : UNAVAILABLE;
}
function Row({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return <div className="min-w-0"><dt className="text-dim">{label}</dt><dd className={`break-words text-silver ${mono ? "mono break-all" : ""}`}>{children}</dd></div>;
}
const CHANGE_LABEL: Record<string, string> = { vac: "VAC bans", game: "Game bans", community: "Community ban", economy: "Economy ban" };

export default async function EnhancedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await pageUser(`/cases/${id}/enhanced`);
  // Object-level check: owner only. Anyone else sees a 404.
  const c = await db.case.findFirst({ where: { publicId: id, reporterId: user.id, removedAt: null } });
  if (!c) notFound();

  const crumbs = <Crumbs items={[{ name: "Home", href: "/" }, { name: "Dashboard", href: "/dashboard" }, { name: c.publicId, href: `/cases/${c.publicId}` }, { name: "Enhanced Report" }]} />;

  if (!c.enhanced) {
    const premium = await flag("flag.premium_checkout");
    return (
      <div className="container-x pb-8 pt-6 md:pt-10">
        {crumbs}
        <h1 className="mt-5 text-3xl font-bold md:text-4xl">Enhanced Report</h1>
        <div className="mt-6 max-w-2xl">
          <Notice title="This case does not have an Enhanced Report">The Enhanced Report is an optional one-time purchase for a single case. If you have paid and the order is still confirming, it will appear here automatically once the payment is confirmed — check the order in your <Link className="underline" href="/dashboard?tab=payments">payment history</Link>.</Notice>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/cases/${c.publicId}`} className="btn btn-ghost">Back to your case</Link>
            {premium ? <Link href={`/checkout?case=${c.publicId}`} className="btn btn-primary" rel="nofollow">See what is included</Link> : <span className="inline-flex min-h-11 items-center rounded-lg border border-dashed border-line-2 px-3 text-sm text-mute">Not on sale yet</span>}
          </div>
        </div>
      </div>
    );
  }

  const [report, watch] = await Promise.all([
    buildEnhancedReport(c.targetSteamId).catch(() => null),
    db.watchlistItem.findUnique({ where: { userId_targetSteamId: { userId: user.id, targetSteamId: c.targetSteamId } } }),
  ]);
  const items = readEvidenceItems(c);
  const s = report?.profile.summary ?? null;
  const b = report?.profile.bans ?? null;
  const changes = report?.banHistory.filter((h) => h.changes) ?? [];
  const monitoring = watch && (!watch.expiresAt || watch.expiresAt > new Date()) ? watch : null;

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      {crumbs}
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Enhanced Report · private to you</p>
          <h1 className="mono mt-1 break-all text-3xl font-bold md:text-4xl">{c.publicId}</h1>
          <p className="mt-2 break-words text-mute">{c.targetName ?? s?.personaName ?? "Unknown player"} · <span className="mono break-all">{c.targetSteamId}</span></p>
        </div>
        <a href={`/api/cases/${c.publicId}/summary`} className="btn btn-primary" rel="nofollow">Download private case summary</a>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="panel p-4 sm:p-5" aria-labelledby="rp-h">
            <h2 id="rp-h" className="text-xl font-bold">Public-account report</h2>
            {!report ? (
              <div className="mt-3"><Notice tone="warn" title="Unavailable right now">Steam data could not be loaded. Nothing is assumed in its place — reload the page in a few minutes.</Notice></div>
            ) : (
              <>
                <p className="mt-1 text-sm text-mute">Source: official Steam Web API, public data only. Fetched {fmtDT(report.profile.fetchedAt)}{report.profile.fromCache ? " (cached copy)" : ""}.</p>
                {!s && <div className="mt-3"><Notice tone="warn" title="Profile unavailable">{report.profile.unavailable === "not_found" ? "Steam has no profile with this ID." : report.profile.unavailable === "no_api_key" ? "Steam lookups are not configured on the service right now." : "Steam did not respond. Try again shortly."} Unavailable is not the same as “clean”.</Notice></div>}

                <h3 className="display mt-5 text-base font-semibold">Profile</h3>
                <dl className="mt-2 grid gap-4 text-sm sm:grid-cols-2">
                  <Row label="Current name">{s ? s.personaName : UNAVAILABLE}</Row>
                  <Row label="Profile visibility">{report.visibility === "public" ? "Public" : report.visibility === "private" ? "Private or friends-only" : UNAVAILABLE}</Row>
                  <Row label="Account created">{show(report.accountAge, (a) => fmtD(a.createdAt))}</Row>
                  <Row label="Account age">{show(report.accountAge, (a) => `${a.years} ${a.years === 1 ? "year" : "years"}, ${a.days} ${a.days === 1 ? "day" : "days"} (${a.totalDays.toLocaleString("en-GB")} days)`)}</Row>
                  <Row label="Steam level">{show(report.steamLevel, (n) => <span className="mono">{n}</span>)}</Row>
                  <Row label="Country shown on profile">{s ? s.countryCode ?? NOT_SHARED : UNAVAILABLE}</Row>
                  <Row label="CS2 playtime, total">{show(report.cs2Playtime, (p) => (p.listed ? <span className="mono">{hours(p.totalMinutes)}</span> : <span className="text-mute">CS2 is not among this profile’s visible games</span>))}</Row>
                  <Row label="CS2 playtime, last two weeks">{show(report.cs2Playtime, (p) => (p.listed ? <span className="mono">{hours(p.twoWeeksMinutes)}</span> : <span className="text-mute">CS2 is not among this profile’s visible games</span>))}</Row>
                </dl>

                <h3 className="display mt-6 text-base font-semibold">Public ban record</h3>
                {!b ? <p className="mt-2 text-sm">{UNAVAILABLE} <span className="text-dim">— not the same as “no bans”.</span></p> : (
                  <dl className="mt-2 grid gap-4 text-sm sm:grid-cols-2">
                    <Row label="VAC bans on record" mono>{b.numberOfVacBans}</Row>
                    <Row label="Game bans on record" mono>{b.numberOfGameBans}</Row>
                    {b.numberOfVacBans + b.numberOfGameBans > 0 && <Row label="Days since last ban" mono>{b.daysSinceLastBan}</Row>}
                    <Row label="Community ban">{b.communityBanned ? "Yes" : "No"}</Row>
                    <Row label="Economy ban">{b.economyBan === "none" ? "None" : b.economyBan}</Row>
                  </dl>
                )}
                <p className="hint">Steam does not say which game a ban applies to or why it was issued.</p>

                <h3 className="display mt-6 text-base font-semibold">Ban changes observed by CS2Police</h3>
                {changes.length === 0 ? <p className="mt-2 text-sm text-mute">No changes observed. This only covers periods in which the account was being monitored by us; it is not a full history.</p> : (
                  <ul className="mt-2 grid gap-2 text-sm">
                    {changes.map((h) => (
                      <li key={h.observedAt} className="rounded-lg border border-line p-3">
                        <span className="text-dim">{fmtDT(h.observedAt)}</span>
                        <span className="mt-0.5 block break-words text-silver">{Object.entries(h.changes ?? {}).map(([k, v]) => `${CHANGE_LABEL[k] ?? k}: ${String(v.from)} → ${String(v.to)}`).join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="display mt-6 text-base font-semibold">SteamID formats</h3>
                <dl className="mt-2 grid gap-4 text-sm sm:grid-cols-2">
                  <Row label="SteamID64" mono>{report.formats.steamId64}</Row>
                  <Row label="SteamID3" mono>{report.formats.steamId3}</Row>
                  <Row label="SteamID2" mono>{report.formats.steamId2}</Row>
                  <Row label="SteamID2 (legacy)" mono>{report.formats.steamId2Legacy}</Row>
                  <Row label="Account ID" mono>{report.formats.accountId}</Row>
                  <Row label="Hex" mono>{report.formats.hex}</Row>
                  <div className="min-w-0 sm:col-span-2"><dt className="text-dim">Profile URL</dt><dd><a className="break-all text-blue-2 underline underline-offset-2" href={report.formats.profileUrl} target="_blank" rel="noopener nofollow">{report.formats.profileUrl}</a></dd></div>
                </dl>

                <div className="mt-6"><Notice title="None of this indicates cheating">{report.disclaimer}</Notice></div>
              </>
            )}
          </section>

          <section className="panel p-4 sm:p-5" aria-labelledby="ev-h">
            <h2 id="ev-h" className="text-xl font-bold">Evidence organiser</h2>
            <p className="mb-4 mt-1 text-sm text-mute">Optional. Keep the rounds and moments worth reviewing in one place. Up to {EVIDENCE_MAX_ITEMS} entries; they are included in your case summary.</p>
            <EvidenceOrganizer caseId={c.publicId} initial={items} categories={EVIDENCE_CATEGORIES} max={EVIDENCE_MAX_ITEMS} expiresAt={c.evidenceExpiresAt && c.evidenceExpiresAt > new Date() ? c.evidenceExpiresAt.toISOString() : null} />
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Private case summary</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">One Markdown file with your case details, notes, organised evidence, this report snapshot and the official submission steps. Save your evidence entries before downloading.</p>
            <a href={`/api/cases/${c.publicId}/summary`} className="btn btn-ghost mt-3 w-full" rel="nofollow">Download summary (.md)</a>
          </div>
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Public-ban monitoring</h2>
            {monitoring ? (
              <>
                <dl className="mt-2 grid gap-3 text-sm">
                  <Row label="Status"><span className="badge badge-ok">Active</span></Row>
                  <Row label="Monitoring ends">{monitoring.expiresAt ? fmtD(monitoring.expiresAt) : "No end date (on your free watchlist)"}</Row>
                  <Row label="Last checked">{monitoring.lastCheckedAt ? fmtDT(monitoring.lastCheckedAt) : <span className="text-mute">Not checked yet</span>}</Row>
                </dl>
                <div className="mt-3 border-t border-line pt-3"><MonitorToggle id={monitoring.id} initial={monitoring.notify} /></div>
              </>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-mute">Monitoring is not active for this account — the monitoring period has ended or the entry was removed from your watchlist. You can add the account again from your <Link className="text-blue-2 underline underline-offset-2" href="/dashboard?tab=watchlist">watchlist</Link>.</p>
            )}
            <p className="hint">A change in the public ban record does not show that any report caused it.</p>
          </div>
          <Link href={`/cases/${c.publicId}`} className="btn btn-ghost w-full">Back to case and submission steps</Link>
          <Notice tone="warn">This report is not sent to Valve and does not increase the chance of a ban. Only you can submit a report, from your own Steam account.</Notice>
        </aside>
      </div>
    </div>
  );
}
