import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { abuseLinks } from "@/lib/admin/safety";
import { communitySubject } from "@/lib/community/moderation";
import { ActionButton } from "@/components/admin/ActionButton";
import { Card, PageHead, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Abuse report" };

export default async function AbuseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await adminPage("cases.read");
  const { id } = await params;
  const r = await db.abuseReport.findUnique({ where: { id } });
  if (!r) notFound();
  const [links, reporter, resolver, community] = await Promise.all([
    abuseLinks(r.subjectRef).catch(() => null),
    r.reporterUserId ? db.user.findUnique({ where: { id: r.reporterUserId }, select: { id: true, personaName: true } }) : null,
    r.resolvedById ? db.user.findUnique({ where: { id: r.resolvedById }, select: { id: true, personaName: true } }) : null,
    communitySubject(r.subjectRef).catch(() => null),
  ]);
  const mod = can(user.role, "cases.moderate");
  const noMod = mod ? undefined : "Requires the cases.moderate permission.";
  const api = `/api/admin/abuse/${r.id}`;
  const noLinks = links && !links.cases.length && !links.users.length && !links.steamIds.length;

  return (
    <>
      <PageHead title={`Abuse report ${r.id.slice(-8).toUpperCase()}`} lead="A complaint from the public abuse form. Treat the content as an unverified claim." actions={<Link href="/admin/abuse" className="btn btn-ghost btn-sm">← Abuse queue</Link>} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Complaint">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-mute"><span className={`badge ${r.status === "OPEN" ? "badge-warn" : r.status === "RESOLVED" ? "badge-ok" : ""}`}>{r.status}</span><span className="badge">{r.subjectType.replace("_", " ")}</span><span>Received {fmtDT(r.createdAt)}</span></p>
          <h3 className="label">Subject reference given by the complainant</h3>
          <p className="mono break-words text-sm text-silver">{r.subjectRef ?? <span className="text-dim">None given</span>}</p>
          <h3 className="label mt-4">Message</h3>
          <p className="whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-sm text-silver">{r.message}</p>
          <h3 className="label mt-4">From</h3>
          <p className="break-words text-sm text-silver">
            {reporter ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${reporter.id}`}>{reporter.personaName}</Link> : r.reporterUserId ? "Signed-in user (account no longer exists)" : "Anonymous visitor"}
            {r.contactEmail ? <> · contact: <span className="mono">{r.contactEmail}</span></> : <span className="text-dim"> · no contact address given</span>}
          </p>
        </Card>

        <div className="grid content-start gap-4">
          <Card title="Related records">
            {links === null ? <p className="text-sm text-mute">Unavailable: related records could not be looked up.</p> : noLinks ? (
              <p className="text-sm text-mute">The subject reference does not contain a case id (CSP-…) or a SteamID64, so nothing could be linked automatically.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {links.cases.map((c) => <li key={c.id}>Case <Link prefetch={false} className="mono text-blue-2 hover:underline" href={`/admin/cases/${c.id}`}>{c.publicId}</Link> <span className="text-mute">({c.status}{c.removedAt ? ", removed" : ""})</span> · <Link className="text-blue-2 hover:underline" href={`/admin/users/${c.reporterId}`}>its reporter</Link></li>)}
                {links.users.map((u) => <li key={u.id}>User <Link className="text-blue-2 hover:underline" href={`/admin/users/${u.id}`}>{u.personaName}</Link> <span className="mono text-mute">{u.steamId}</span> · <Link className="text-blue-2 hover:underline" href={`/admin/cases?reporter=${u.id}`}>cases they prepared</Link></li>)}
                {links.steamIds.map((s) => {
                  const cnt = links.casesAboutSteamId.find((x) => x.steamId === s)?.count ?? 0;
                  return <li key={s}>SteamID <span className="mono">{s}</span>: {cnt > 0 ? <Link className="text-blue-2 hover:underline" href={`/admin/cases?target=${s}`}>{cnt} case{cnt === 1 ? "" : "s"} prepared about this account</Link> : <span className="text-mute">no cases prepared about this account</span>}{!links.users.some((u) => u.steamId === s) && <span className="text-mute"> · not a registered user</span>}</li>;
                })}
                {links.cases.length === 0 && /CSP-/i.test(r.subjectRef ?? "") && <li className="text-mute">A case id was mentioned but no case with that id exists.</li>}
              </ul>
            )}
          </Card>

          {community && (
            <Card title="Community item">
              {!community.exists ? <p className="text-sm text-mute">The reported {community.kind} no longer exists (deleted by its owner or with their account).</p> : (
                <div className="grid gap-2 text-sm">
                  <p className="text-silver">
                    {community.kind === "listing" || community.kind === "contact" ? <>Team Finder {community.kind === "contact" ? "contact request" : "listing"}</> : community.kind === "team" ? <>Team <strong>{"name" in community ? community.name : ""}</strong> ({"members" in community ? community.members : 0} members)</> : <>Tournament <strong>{"name" in community ? community.name : ""}</strong> · {"status" in community ? community.status : ""} · {"visibility" in community ? community.visibility : ""}</>}
                    {community.hidden && <span className="badge badge-warn ml-2">hidden</span>}
                  </p>
                  {"about" in community && community.about && <p className="whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-2 text-silver">{community.about}</p>}
                  {community.user && <p>{community.kind === "tournament" ? "Organizer" : community.kind === "team" ? "Owner" : "Author"}: <Link className="text-blue-2 hover:underline" href={`/admin/users/${community.user.id}`}>{community.user.personaName}</Link> <span className="mono text-mute">{community.user.steamId}</span></p>}
                  <p className="text-xs text-dim">Staff see metadata only: a team&apos;s private notes, boards and schedule are never shown here.</p>
                  {(() => {
                    const kind = community.kind === "contact" ? "listing" : community.kind;
                    const target = community.kind === "contact" || community.kind === "listing" ? ("listingId" in community ? community.listingId : null) : community.id;
                    if (!target) return <p className="text-mute">The sender has no Team Finder listing to hide; restrict the account instead if needed.</p>;
                    return community.hidden
                      ? <ActionButton label={`Restore ${kind}`} url="/api/admin/community" payload={{ kind, id: target, hidden: false }} reason confirm={`Make this ${kind} visible again?`} disabled={!mod} disabledReason={noMod} />
                      : <ActionButton label={`Hide ${kind}`} tone="danger" url="/api/admin/community" payload={{ kind, id: target, hidden: true }} reason confirm={`Hide this ${kind} from search and public pages? Its owner sees the reason.`} disabled={!mod} disabledReason={noMod} />;
                  })()}
                </div>
              )}
            </Card>
          )}

          <Card title="Resolution">
            {r.status === "OPEN" ? (
              <>
                <p className="mb-3 text-sm text-mute">Act on the related case or user first (remove content, restrict the reporter), then close this report with a note describing what was done.</p>
                <div className="flex flex-wrap gap-3">
                  <ActionButton label="Resolve" tone="primary" url={api} payload={{ status: "RESOLVED" }} fields={[{ name: "resolution", label: "Resolution note (what was done)", type: "textarea", required: true }]} confirm="Close this report as resolved?" disabled={!mod} disabledReason={noMod} />
                  <ActionButton label="Dismiss" url={api} payload={{ status: "DISMISSED" }} fields={[{ name: "resolution", label: "Why no action was taken", type: "textarea", required: true }]} confirm="Close this report without action?" disabled={!mod} disabledReason={noMod} />
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-silver">{r.status === "RESOLVED" ? "Resolved" : "Dismissed"} {fmtDT(r.resolvedAt)}{resolver ? <> by <Link className="text-blue-2 hover:underline" href={`/admin/users/${resolver.id}`}>{resolver.personaName}</Link></> : ""}.</p>
                <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-sm text-silver">{r.resolution ?? "No note recorded."}</p>
                <div className="mt-3"><ActionButton label="Reopen" url={api} payload={{ status: "OPEN" }} reason confirm="Put this report back in the open queue? The previous note is kept in the audit log." disabled={!mod} disabledReason={noMod} /></div>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
