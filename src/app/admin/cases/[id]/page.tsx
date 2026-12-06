import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ipHash } from "@/lib/crypto";
import { clientIp } from "@/lib/session";
import { can, ROLE_RANK } from "@/lib/rbac";
import { REPORT_REASONS, type ReportReason } from "@/lib/cases";
import { CASE_STATUS_LABEL, RISK_FLAGS, SIGNAL_THRESHOLDS, getCaseMeta, signalsForCase } from "@/lib/admin/safety";
import { ActionButton } from "@/components/admin/ActionButton";
import { RevealEvidence } from "@/components/admin/safety/RevealEvidence";
import { Card, PageHead, fmtD, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Case" };

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[190px_minmax(0,1fr)]"><dt className="text-sm text-dim">{k}</dt><dd className="min-w-0 break-words text-sm text-silver">{children}</dd></div>;
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await adminPage("cases.read");
  const { id } = await params;
  const c = await getCaseMeta(id);
  if (!c) notFound();
  // Every open of a private case is recorded.
  await audit({ actorId: user.id, actorRole: user.role, action: "case.view", subjectType: "Case", subjectId: c.id, after: { publicId: c.publicId }, ipHash: ipHash(await clientIp()) });

  const [signals, reporterCases, order, canAudit] = await Promise.all([
    signalsForCase(c.id).catch(() => null),
    db.case.count({ where: { reporterId: c.reporterId } }).catch(() => null),
    can(user.role, "finance.read") ? db.order.findFirst({ where: { caseId: c.id }, orderBy: { createdAt: "desc" }, select: { id: true, publicId: true, status: true } }).catch(() => null) : null,
    can(user.role, "audit.read"),
  ]);
  const history = canAudit ? await db.auditLog.findMany({ where: { subjectType: "Case", subjectId: c.id, action: { not: "case.view" } }, orderBy: { createdAt: "desc" }, take: 15 }).catch(() => []) : [];

  const mod = can(user.role, "cases.moderate");
  const noMod = mod ? undefined : "Requires the cases.moderate permission.";
  const r = c.reporter;
  const outranked = user.role !== "OWNER" && ROLE_RANK[r.role] >= ROLE_RANK[user.role];
  const noReporter = noMod ?? (outranked ? "You cannot change an account with an equal or higher role." : undefined);
  const api = `/api/admin/cases/${c.id}`;
  const evidenceBlock = !mod ? "Revealing evidence requires the cases.moderate permission." : !c.hasEvidence ? "No evidence is stored for this case (never added, removed by staff, or deleted by retention)." : c.evidenceExpired ? "The evidence has passed its retention date and is deleted by the next retention run." : undefined;
  const availableFlags = RISK_FLAGS.filter((f) => !r.riskFlags.includes(f));

  return (
    <>
      <PageHead
        title={`Case ${c.publicId}`}
        lead="A private report-preparation note. Opening this page was recorded in the audit log. Nothing here is a finding about the reported account."
        actions={<Link href="/admin/cases" className="btn btn-ghost btn-sm">← All cases</Link>}
      />
      {c.removedAt && <p className="mb-4 rounded-xl border border-[#7a2d3a] bg-danger-deep p-3 text-sm text-[#ffd4d4]" role="status"><strong>Removed by staff</strong> on {fmtDT(c.removedAt)}. The reporter can no longer see this case and its evidence was erased. Reason: {c.removedReason ?? "—"}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Details">
          <dl>
            <Row k="Status"><span className="badge">{CASE_STATUS_LABEL[c.status]}</span>{c.status === "USER_MARKED_SUBMITTED" && <span className="ml-2 text-xs text-dim">Self-declared by the reporter; not verified by us.</span>}</Row>
            <Row k="Enhanced report">{c.enhanced ? "Yes" : "No"}{order && <> · order <Link className="mono text-blue-2 hover:underline" href={`/admin/finance/orders/${order.id}`}>{order.publicId}</Link> ({order.status})</>}</Row>
            <Row k="Reported account"><span className="mono">{c.targetSteamId}</span>{c.targetName && <span className="text-mute"> · name at creation: {c.targetName}</span>} · <Link className="text-blue-2 hover:underline" href={`/admin/cases?target=${c.targetSteamId}`}>cases for this SteamID</Link></Row>
            <Row k="Category chosen">{REPORT_REASONS[c.reason as ReportReason] ?? c.reason}</Row>
            <Row k="Match context">{c.matchContext ? <span className="whitespace-pre-wrap">{c.matchContext}</span> : <span className="text-dim">Not provided</span>}</Row>
            <Row k="Created">{fmtDT(c.createdAt)}</Row>
            <Row k="Last updated">{fmtDT(c.updatedAt)}</Row>
            <Row k="Marked submitted">{fmtDT(c.submittedMarkedAt)}</Row>
            <Row k="Archived">{fmtDT(c.archivedAt)}</Row>
            <Row k="Evidence">{c.hasEvidence ? (c.evidenceExpired ? `Stored, retention date passed (${fmtD(c.evidenceExpiresAt)})` : `Stored, encrypted${c.evidenceExpiresAt ? ` · deleted after ${fmtD(c.evidenceExpiresAt)}` : ""}`) : "None stored"}</Row>
            <Row k="Internal id"><span className="mono text-mute">{c.id}</span></Row>
          </dl>
        </Card>

        <div className="grid content-start gap-4">
          <Card title="Reporter">
            <dl>
              <Row k="Account"><Link className="text-blue-2 hover:underline" href={`/admin/users/${r.id}`}>{r.personaName}</Link> <span className="mono text-mute">{r.steamId}</span></Row>
              <Row k="State">{r.state}{r.role !== "USER" && <span className="badge badge-blue ml-2">{r.role.replace("_", " ")}</span>}</Row>
              <Row k="Report preparation">{r.restrictReporting ? <span className="badge badge-warn">Disabled</span> : <span className="badge badge-ok">Allowed</span>}</Row>
              <Row k="Risk flags">{r.riskFlags.length ? r.riskFlags.map((f) => <span key={f} className="badge badge-warn mr-1">{f}</span>) : <span className="text-dim">None</span>}</Row>
              <Row k="Cases by reporter">{reporterCases === null ? "Unavailable" : <Link className="text-blue-2 hover:underline" href={`/admin/cases?reporter=${r.id}`}>{reporterCases} in total</Link>}</Row>
              <Row k="Member since">{fmtD(r.createdAt)}</Row>
            </dl>
          </Card>
          <Card title="Signals at creation">
            {signals === null ? <p className="text-sm text-mute">Unavailable: the signal counts could not be computed.</p> : (
              <dl>
                <Row k="Reporter’s cases in 24h"><strong className={signals.reporter24h >= SIGNAL_THRESHOLDS.reporter24h ? "text-warn" : ""}>{signals.reporter24h}</strong> (including this one)</Row>
                <Row k="Distinct reporters, 24h"><strong className={signals.targetReporters24h >= SIGNAL_THRESHOLDS.targetReporters24h ? "text-warn" : ""}>{signals.targetReporters24h}</strong> for this target</Row>
                <Row k="Distinct reporters, 7d"><strong className={signals.targetReporters7d >= SIGNAL_THRESHOLDS.targetReporters7d ? "text-warn" : ""}>{signals.targetReporters7d}</strong> for this target</Row>
              </dl>
            )}
            <p className="hint">{signals?.flagged ? "Above the review threshold. " : ""}These counts are a signal for possible reporter abuse or a targeting campaign. They are never evidence against the reported account.</p>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Evidence (encrypted)">
          <RevealEvidence caseId={c.id} disabledReason={evidenceBlock} />
        </Card>

        <Card title="Moderation">
          <p className="mb-3 text-sm text-mute">Each action applies to this one case, needs a reason and is audited with before/after. There is no bulk action, no submission to Steam and no export of evidence.</p>
          <div className="flex flex-wrap gap-3">
            {c.status === "ARCHIVED"
              ? <ActionButton label="Unarchive" url={api} payload={{ action: "unarchive" }} reason confirm="Return this case to its previous status?" disabled={!mod} disabledReason={noMod} />
              : <ActionButton label="Archive" url={api} payload={{ action: "archive" }} reason confirm="Archive this case? The reporter still sees it as archived; archived cases are deleted after the retention period." disabled={!mod} disabledReason={noMod} />}
            {c.removedAt
              ? <ActionButton label="Restore removed case" url={api} payload={{ action: "restore" }} reason confirm="Make this case visible to the reporter again? Only the metadata returns: the erased evidence cannot be restored." disabled={!mod} disabledReason={noMod} />
              : <ActionButton label="Remove abusive content" tone="danger" url={api} payload={{ action: "remove" }} reason confirm="Remove this case? Its stored evidence is permanently erased and the reporter will no longer see the case. The reason is stored on the case." disabled={!mod} disabledReason={noMod} />}
          </div>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-silver">Reporter</h3>
          <div className="flex flex-wrap gap-3">
            {r.restrictReporting
              ? <ActionButton label="Re-enable reporting" url={`${api}/reporter`} payload={{ action: "unrestrict" }} reason confirm={`Allow ${r.personaName} to prepare reports again?`} disabled={!!noReporter} disabledReason={noReporter} />
              : <ActionButton label="Disable reporting for reporter" tone="danger" url={`${api}/reporter`} payload={{ action: "restrict" }} reason confirm={`Stop ${r.personaName} from preparing new reports? Existing cases are kept. They are told to contact support to appeal.`} disabled={!!noReporter} disabledReason={noReporter} />}
            <ActionButton label="Add risk flag" url={`${api}/reporter`} payload={{ action: "flag" }} reason fields={[{ name: "flag", label: "Risk flag", type: "select", options: [...availableFlags], required: true }]} confirm="Add an internal risk flag to the reporter’s account. Flags are visible to staff only." disabled={!!noReporter || availableFlags.length === 0} disabledReason={noReporter ?? "The reporter already has every available flag."} />
          </div>
        </Card>
      </div>

      {canAudit && (
        <div className="mt-4">
          <Card title="Staff actions on this case" actions={<Link className="btn btn-ghost btn-sm" href={`/admin/audit?subjectType=Case&subjectId=${c.id}`}>Full audit trail</Link>}>
            {history.length === 0 ? <p className="text-sm text-mute">No moderation actions or evidence reveals are recorded for this case. (Page views are in the full audit trail.)</p> : (
              <div className="table-wrap"><table className="table">
                <thead><tr><th scope="col">When</th><th scope="col">Action</th><th scope="col">Actor</th><th scope="col">Reason</th></tr></thead>
                <tbody>{history.map((h) => <tr key={h.id}><td className="whitespace-nowrap text-mute">{fmtDT(h.createdAt)}</td><td className="mono">{h.action}</td><td>{h.actorId ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${h.actorId}`}>{h.actorRole ?? "staff"}</Link> : "system"}</td><td className="min-w-[200px] break-words">{h.reason ?? "—"}</td></tr>)}</tbody>
              </table></div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
