import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { actBlock, activeEntitlementWhere, LIVE_WINDOW_MS, ROLES } from "@/lib/admin/users";
import { Card, Empty, JsonDiff, PageHead, fmtD, fmtDT, usd } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { DownloadButton } from "@/components/admin/users/DownloadButton";
import { NoticeForm } from "@/components/admin/users/NoticeForm";

export const metadata = { title: "User" };

const maskEmail = (e: string) => { const [l, d] = e.split("@"); return `${l.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(6, l.length - 1)))}@${d ?? ""}`; };
const prefs = (j: unknown): [string, string][] => (j && typeof j === "object" && !Array.isArray(j) ? Object.entries(j as Record<string, unknown>).map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)]) : []);

function DL({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(110px,auto)_1fr]">
      {items.map(([k, v]) => <div key={k} className="contents"><dt className="text-dim">{k}</dt><dd className="min-w-0 break-words text-silver">{v}</dd></div>)}
    </dl>
  );
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { user: me, session } = await adminPage("users.read");
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id } });
  if (!u) notFound();

  const P = {
    moderate: can(me.role, "users.moderate"), entitle: can(me.role, "users.entitle"), exportData: can(me.role, "users.export"), del: can(me.role, "users.delete"),
    notify: can(me.role, "users.notify"), roles: can(me.role, "roles.assign"), cases: can(me.role, "cases.read"), finance: can(me.role, "finance.read"),
    support: can(me.role, "support.read"), audit: can(me.role, "audit.read"),
  };
  const now = new Date();
  const [sessions, entitlements, notes, tickets, auditRows, caseCount, cases, orders] = await Promise.all([
    db.session.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.entitlement.findMany({ where: { userId: id }, orderBy: { startsAt: "desc" }, take: 25 }),
    db.userNote.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
    P.support ? db.ticket.findMany({ where: { userId: id }, orderBy: { updatedAt: "desc" }, take: 20 }) : Promise.resolve([]),
    db.auditLog.findMany({ where: { OR: [{ subjectType: "User", subjectId: id }, { actorId: id, action: { in: ["user.signup", "owner.bootstrap"] } }] }, orderBy: { createdAt: "desc" }, take: 30 }),
    P.cases ? db.case.count({ where: { reporterId: id } }) : Promise.resolve(null),
    P.cases ? db.case.findMany({ where: { reporterId: id }, orderBy: { createdAt: "desc" }, take: 15, select: { id: true, publicId: true, status: true, enhanced: true, removedAt: true, createdAt: true, reason: true } }) : Promise.resolve([]),
    P.finance ? db.order.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, publicId: true, status: true, priceUsdCents: true, payCurrency: true, createdAt: true, confirmedAt: true } }) : Promise.resolve([]),
  ]);
  const people = await db.user.findMany({ where: { id: { in: [...new Set([...notes.map((n) => n.authorId), ...auditRows.map((a) => a.actorId).filter((x): x is string => !!x)])] } }, select: { id: true, personaName: true } });
  const nameOf = (pid: string | null) => (pid ? people.find((p) => p.id === pid)?.personaName ?? pid : "System");
  const activeEnt = await db.entitlement.count({ where: { userId: id, ...activeEntitlementWhere(now) } });

  const isSelf = u.id === me.id;
  const block = actBlock({ id: me.id, role: me.role }, u);
  const blockReason = block ? `Not available: ${block}.` : undefined;
  const need = (ok: boolean, perm: string) => (ok ? blockReason : `Requires the ${perm} permission.`);
  const api = (a: string) => `/api/admin/users/${u.id}/${a}`;
  const deleted = u.state === "DELETED";
  const liveSessions = sessions.filter((s) => !s.revokedAt && s.expiresAt > now);
  const revocable = liveSessions.filter((s) => s.id !== session.id);
  const sessionBlock = actBlock({ id: me.id, role: me.role }, u, { allowSelf: true });
  const grantable = cases.filter((c) => !c.enhanced && !c.removedAt).map((c) => c.publicId);

  type Ev = { at: Date; label: string; detail?: string; href?: string };
  const timeline: Ev[] = [
    { at: u.createdAt, label: "Account created" },
    ...sessions.map((s) => ({ at: s.createdAt, label: "Signed in", detail: "new session" })),
    ...cases.map((c) => ({ at: c.createdAt, label: `Case ${c.publicId} created`, detail: c.status, href: `/admin/cases/${c.id}` })),
    ...orders.map((o) => ({ at: o.createdAt, label: `Order ${o.publicId}`, detail: `${o.status} · ${usd(o.priceUsdCents)}`, href: `/admin/finance/orders/${o.id}` })),
    ...tickets.map((t) => ({ at: t.createdAt, label: `Support ticket ${t.publicId}`, detail: t.category, href: `/admin/support/${t.id}` })),
    ...auditRows.filter((a) => a.action !== "user.signup").map((a) => ({ at: a.createdAt, label: a.actorId === u.id ? a.action : `Staff action: ${a.action}`, detail: a.actorId === u.id ? undefined : `by ${nameOf(a.actorId)}${a.reason ? ` — ${a.reason}` : ""}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 40);

  return (
    <>
      <p className="mb-3 text-sm"><Link href="/admin/users" className="text-blue-2 hover:underline">← All users</Link></p>
      <PageHead
        title={u.personaName}
        lead={`Internal ID ${u.id}`}
        actions={<>
          {P.exportData ? <DownloadButton url={`/api/admin/users/${u.id}/export`} label="Export user data (JSON)" /> : <ActionButton label="Export user data (JSON)" url={api("export")} small disabled disabledReason="Requires the users.export permission." />}
        </>}
      />

      <div className="panel mb-4 flex flex-wrap items-center gap-4 p-4">
        {u.avatarUrl ? <img src={u.avatarUrl} alt="" width={64} height={64} className="h-16 w-16 rounded-xl border border-line-2" /> : <div aria-hidden="true" className="h-16 w-16 rounded-xl border border-line-2 bg-ink" />}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className={`badge ${u.state === "ACTIVE" ? "badge-ok" : u.state === "SUSPENDED" ? "badge-danger" : ""}`}>{u.state}</span>
            <span className={`badge ${u.role === "USER" ? "" : "badge-blue"}`}>{u.role.replace("_", " ")}</span>
            {activeEnt > 0 && <span className="badge badge-blue">Premium</span>}
            {u.restrictReporting && <span className="badge badge-warn">Reporting restricted</span>}
            {u.restrictCheckout && <span className="badge badge-warn">Checkout restricted</span>}
            {isSelf && <span className="badge">This is you</span>}
          </p>
          <p className="mono mt-2 break-all text-sm text-mute">{u.emailLogin ? "Email sign-in" : "SteamID64 "+u.steamId}</p>
          {u.emailLogin ? null : deleted
            ? <p className="mt-1 text-sm text-mute">Profile link removed on deletion.</p>
            : <p className="mt-1 text-sm"><a className="text-blue-2 underline underline-offset-2" href={`https://steamcommunity.com/profiles/${u.steamId}`} target="_blank" rel="noopener noreferrer nofollow">Open Steam profile (external site)</a></p>}
          {u.state === "SUSPENDED" && <p className="mt-1 text-sm text-warn">Suspended: {u.suspendedReason ?? "no reason recorded"}. The user can appeal through the contact page (support category “appeal”).</p>}
          {deleted && <p className="mt-1 text-sm text-mute">Deleted and anonymised on {fmtDT(u.deletedAt)}. Order records are retained for accounting.</p>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Profile">
          <DL items={[
            ["Signed up", fmtDT(u.createdAt)],
            ["Last sign-in", fmtDT(u.lastLoginAt)],
            ["Last active", fmtDT(u.lastActiveAt)],
            ["Locale", u.locale],
            ["Country", u.country ?? "Not recorded"],
            ["Acquisition", u.acquisitionChannel ?? "Not recorded"],
            ["UTM", [u.utmSource, u.utmMedium, u.utmCampaign].some(Boolean) ? `${u.utmSource ?? "—"} / ${u.utmMedium ?? "—"} / ${u.utmCampaign ?? "—"}` : "Not recorded"],
            ["Email", u.email ? <>{P.exportData ? u.email : maskEmail(u.email)} <span className={`badge ${u.emailVerifiedAt ? "badge-ok" : "badge-warn"}`}>{u.emailVerifiedAt ? "Verified" : "Unverified"}</span></> : "None on file"],
            ["Two-factor", u.role === "USER" ? "Not applicable (not staff)" : u.totpEnabledAt ? `Enrolled ${fmtD(u.totpEnabledAt)}` : "Not enrolled"],
          ]} />
        </Card>

        <Card title="Consent & notification preferences (read-only)">
          <h3 className="text-xs font-semibold uppercase text-dim">Consent</h3>
          {prefs(u.consent).length === 0 ? <p className="mt-1 text-sm text-mute">No consent choices recorded.</p> : <div className="mt-1"><DL items={prefs(u.consent)} /></div>}
          <h3 className="mt-4 text-xs font-semibold uppercase text-dim">Notification preferences</h3>
          {prefs(u.notifyPrefs).length === 0 ? <p className="mt-1 text-sm text-mute">No preferences recorded (defaults apply).</p> : <div className="mt-1"><DL items={prefs(u.notifyPrefs)} /></div>}
          <p className="hint">Only the user can change these, from their own dashboard.</p>
        </Card>

        <Card title="Moderation actions">
          <p className="mb-3 text-sm text-mute">Every action asks for a reason and is written to the audit log with before/after values.</p>
          <div className="flex flex-wrap items-start gap-2">
            {u.state === "SUSPENDED"
              ? <ActionButton label="Unsuspend (restore)" url={api("unsuspend")} reason small tone="primary" confirm="Restore this account to ACTIVE? The user will be able to sign in again." disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />
              : <ActionButton label="Suspend" url={api("suspend")} reason small tone="danger" confirm="Suspend this account? All of its sessions are revoked immediately and it cannot sign in until restored. The reason is shown to staff and the user can appeal via the contact page." disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />}
            {u.restrictReporting
              ? <ActionButton label="Allow reporting" url={api("unrestrict-reporting")} reason small confirm="Let this account prepare case files again?" disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />
              : <ActionButton label="Restrict reporting" url={api("restrict-reporting")} reason small tone="danger" confirm="Stop this account from preparing new case files? Existing cases are not changed." disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />}
            {u.restrictCheckout
              ? <ActionButton label="Allow checkout" url={api("unrestrict-checkout")} reason small confirm="Let this account use checkout again?" disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />
              : <ActionButton label="Restrict checkout" url={api("restrict-checkout")} reason small tone="danger" confirm="Stop this account from starting new orders? Existing orders are not changed." disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />}
            {P.notify && !block && u.state === "ACTIVE"
              ? <NoticeForm userId={u.id} canEmail={!!u.email && !!u.emailVerifiedAt} emailBlockedReason="This user has no verified email address, so only the in-app notice can be sent." />
              : <ActionButton label="Send notice" url={api("notice")} small disabled disabledReason={!P.notify ? "Requires the users.notify permission." : block ? blockReason : "The account is suspended and cannot read in-app notices."} />}
          </div>

          <h3 className="mt-5 text-xs font-semibold uppercase text-dim">Role</h3>
          <div className="mt-2">
            <ActionButton
              label="Assign role" url={api("role")} reason small tone="danger"
              confirm={`Current role: ${u.role}. Changing a role ends all of this account's sessions. The last OWNER can never be demoted.`}
              fields={[{ name: "role", label: "New role", type: "select", options: ROLES.filter((r) => r !== u.role && r !== "OWNER"), required: true }]}
              disabled={!P.roles || isSelf || deleted}
              disabledReason={!P.roles ? "Only an OWNER can assign roles." : isSelf ? "You cannot change your own role." : "The account is deleted."}
            />
          </div>

          <h3 className="mt-5 text-xs font-semibold uppercase text-dim">Deletion / anonymisation</h3>
          <div className="mt-2">
            <ActionButton
              label="Delete & anonymise account" url={api("delete")} reason small tone="danger"
              confirm="This cannot be undone. Sessions are revoked; cases, watchlist, saved configurations and notifications are deleted; the account row is anonymised and marked DELETED. Orders are kept for accounting."
              disabled={!P.del || !!block || u.role === "OWNER"}
              disabledReason={!P.del ? "Requires the users.delete permission." : u.role === "OWNER" ? "An OWNER account cannot be deleted." : blockReason}
            />
          </div>
        </Card>

        <Card title="Subscriptions and Enhanced Reports" actions={<span className={`badge ${activeEnt > 0 ? "badge-blue" : ""}`}>{activeEnt > 0 ? `${activeEnt} active` : "None active"}</span>}>
          {entitlements.length === 0 ? <Empty>No entitlements have ever been granted to this account.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Entitlements for this user</caption>
                <thead><tr><th scope="col">Product</th><th scope="col">Source</th><th scope="col">Starts</th><th scope="col">Expires</th><th scope="col">State</th><th scope="col">Action</th></tr></thead>
                <tbody>
                  {entitlements.map((e) => {
                    const st = e.revokedAt ? "Revoked" : e.expiresAt && e.expiresAt <= now ? "Expired" : e.startsAt > now ? "Scheduled" : "Active";
                    return (
                      <tr key={e.id}>
                        <td>{e.product==="guessfc_month"?"Premium predictions":e.product==="guessfc_ultimate_month"?"Ultimate predictions":e.product}</td><td>{e.source}{e.reason ? <span className="block text-xs text-dim">{e.reason}</span> : null}</td>
                        <td className="mono whitespace-nowrap text-xs">{fmtD(e.startsAt)}</td><td className="mono whitespace-nowrap text-xs">{e.expiresAt ? fmtD(e.expiresAt) : "No expiry"}</td>
                        <td><span className={`badge ${st === "Active" ? "badge-ok" : st === "Revoked" ? "badge-danger" : ""}`}>{st}</span>{e.revokeReason ? <span className="block text-xs text-dim">{e.revokeReason}</span> : null}</td>
                        <td>{st === "Active" || st === "Scheduled" ? <ActionButton label="Revoke" url={`${api("entitlement-revoke")}?eid=${e.id}`} reason small tone="danger" confirm="Revoke this entitlement? If it is tied to a case, that case loses its Enhanced Report." disabled={!P.entitle || (!!block && !isSelf && !deleted)} disabledReason={need(P.entitle, "users.entitle")} /> : <span className="text-dim">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 space-y-3">
            <ActionButton label="Grant free predictions" url={api("prediction-grant")} reason small tone="primary"
              confirm="No payment. Starts now or at the end of existing prediction access. Each day lasts 24 hours."
              fields={[{name:"plan",label:"Prediction plan",type:"select",options:["Premium","Ultimate"],required:true},
                {name:"days",label:"Days",type:"select",options:["1","7","30","365"],required:true}]}
              disabled={!P.entitle || u.state!=="ACTIVE" || (!!block && !isSelf)}
              disabledReason={need(P.entitle,"users.entitle")} successText="Free prediction access granted."/>
            <ActionButton
              label="Grant Enhanced Report" url={api("entitlement-grant")} reason small tone="primary"
              confirm="Grant an Enhanced Report entitlement without payment. Optionally tie it to one of this user's cases (leave empty for an account-level grant)."
              fields={P.cases && grantable.length > 0 ? [{ name: "casePublicId", label: "Tie to case (optional)", type: "select", options: grantable }] : []}
              disabled={!P.entitle || deleted || (!!block && !isSelf)}
              disabledReason={!P.entitle ? "Requires the users.entitle permission." : deleted ? "The account is deleted." : blockReason}
            />
          </div>
        </Card>

        <Card title="Sessions" actions={<ActionButton label="Revoke all sessions" url={api("sessions")} reason small tone="danger" confirm={isSelf ? "Revoke all of your other sessions? The session you are using now is kept." : "Sign this account out everywhere?"} disabled={!P.moderate || !!sessionBlock || revocable.length === 0} disabledReason={!P.moderate ? "Requires the users.moderate permission." : sessionBlock ? `Not available: ${sessionBlock}.` : "There are no active sessions to revoke."} />}>
          {sessions.length === 0 ? <Empty>This account has no recorded sessions.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Sessions (most recent 25). IP addresses are stored only as a salted hash.</caption>
                <thead><tr><th scope="col">Created</th><th scope="col">Last seen</th><th scope="col">User agent</th><th scope="col">IP hash</th><th scope="col">State</th><th scope="col">Action</th></tr></thead>
                <tbody>
                  {sessions.map((s) => {
                    const st = s.revokedAt ? "Revoked" : s.expiresAt <= now ? "Expired" : now.getTime() - s.lastSeenAt.getTime() <= LIVE_WINDOW_MS ? "Live" : "Active";
                    return (
                      <tr key={s.id}>
                        <td className="mono whitespace-nowrap text-xs">{fmtDT(s.createdAt)}</td><td className="mono whitespace-nowrap text-xs">{fmtDT(s.lastSeenAt)}</td>
                        <td className="max-w-[240px] break-words text-xs text-mute">{s.userAgent || "Not recorded"}</td>
                        <td className="mono text-xs">{s.ipHash ?? "—"}</td>
                        <td><span className={`badge ${st === "Live" ? "badge-ok" : st === "Active" ? "badge-blue" : ""}`}>{st}</span>{s.revokedReason ? <span className="block text-xs text-dim">{s.revokedReason}</span> : null}</td>
                        <td>{st === "Live" || st === "Active"
                          ? (s.id === session.id ? <span className="text-xs text-dim">Your current session</span> : <ActionButton label="Revoke" url={`${api("sessions")}?sid=${s.id}`} reason small tone="danger" confirm="Revoke this session?" disabled={!P.moderate || !!sessionBlock} disabledReason={!P.moderate ? "Requires the users.moderate permission." : `Not available: ${sessionBlock}.`} />)
                          : <span className="text-dim">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Risk flags">
          {u.riskFlags.length === 0 ? <Empty>No risk or abuse flags on this account.</Empty> : (
            <ul className="space-y-2">
              {u.riskFlags.map((f) => (
                <li key={f} className="flex flex-wrap items-start justify-between gap-2">
                  <Link href={`/admin/users?flag=${encodeURIComponent(f)}`} className="badge badge-danger">{f}</Link>
                  <ActionButton label="Resolve flag" url={`${api("flag-resolve")}?flag=${encodeURIComponent(f)}`} reason small confirm={`Remove the flag “${f}” from this account?`} disabled={!P.moderate || (!!block && !deleted)} disabledReason={need(P.moderate, "users.moderate")} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <ActionButton label="Add flag" url={api("flag-add")} reason small confirm="Add a risk flag so other staff see it on this account and can filter by it." fields={[{ name: "flag", label: "Flag (lowercase, e.g. report_spam)", required: true, placeholder: "report_spam" }]} disabled={!P.moderate || !!block} disabledReason={need(P.moderate, "users.moderate")} />
          </div>
        </Card>

        {P.cases && (
          <Card title={`Cases (${caseCount ?? 0})`} actions={<Link className="btn btn-ghost btn-sm" href={`/admin/cases?reporter=${u.id}`}>All cases by this user</Link>}>
            {cases.length === 0 ? <Empty>{deleted ? "Cases were deleted with the account." : "This user has not prepared any cases."}</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Most recent cases prepared by this user. Evidence is not shown here.</caption>
                  <thead><tr><th scope="col">Case</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Created</th></tr></thead>
                  <tbody>
                    {cases.map((c) => (
                      <tr key={c.id}>
                        <th scope="row" className="!normal-case !tracking-normal"><Link className="mono text-sm text-blue-2 hover:underline" href={`/admin/cases/${c.id}`}>{c.publicId}</Link></th>
                        <td>{c.reason}</td>
                        <td><span className="badge">{c.status.replaceAll("_", " ")}</span> {c.enhanced && <span className="badge badge-blue">Enhanced</span>} {c.removedAt && <span className="badge badge-danger">Removed</span>}</td>
                        <td className="mono whitespace-nowrap text-xs">{fmtD(c.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {P.finance && (
          <Card title="Payment records" actions={<Link className="btn btn-ghost btn-sm" href={`/admin/finance/orders?user=${u.id}`}>All orders by this user</Link>}>
            {orders.length === 0 ? <Empty>No orders for this account.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Orders for this user (most recent 25)</caption>
                  <thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">Price</th><th scope="col">Currency</th><th scope="col">Created</th><th scope="col">Confirmed</th></tr></thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <th scope="row" className="!normal-case !tracking-normal"><Link className="mono text-sm text-blue-2 hover:underline" href={`/admin/finance/orders/${o.id}`}>{o.publicId}</Link></th>
                        <td><span className={`badge ${o.status === "CONFIRMED" ? "badge-ok" : o.status === "FAILED" || o.status === "EXPIRED" ? "badge-danger" : ""}`}>{o.status.replaceAll("_", " ")}</span></td>
                        <td className="mono">{usd(o.priceUsdCents)}</td><td className="mono uppercase">{o.payCurrency ?? "—"}</td>
                        <td className="mono whitespace-nowrap text-xs">{fmtD(o.createdAt)}</td><td className="mono whitespace-nowrap text-xs">{fmtD(o.confirmedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {P.support && (
          <Card title="Support history">
            {tickets.length === 0 ? <Empty>No support tickets from this account.</Empty> : (
              <ul className="divide-y divide-line text-sm">
                {tickets.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/admin/support/${t.id}`} className="min-w-0 break-words text-blue-2 hover:underline"><span className="mono">{t.publicId}</span> · {t.subject}</Link>
                    <span className="flex items-center gap-2"><span className="badge">{t.category}</span><span className={`badge ${t.status === "OPEN" ? "badge-warn" : t.status === "CLOSED" ? "" : "badge-blue"}`}>{t.status}</span><span className="mono text-xs text-dim">{fmtD(t.updatedAt)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Card title="Internal notes" actions={<ActionButton label="Add note" url={api("note")} small confirm="Internal notes are visible to staff only and are never shown to the user." fields={[{ name: "body", label: "Note", type: "textarea", required: true }]} disabled={!P.moderate || (!!block && !deleted)} disabledReason={need(P.moderate, "users.moderate")} />}>
          {notes.length === 0 ? <Empty>No internal notes yet.</Empty> : (
            <ul className="space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded-lg border border-line bg-ink p-3">
                  <p className="whitespace-pre-wrap break-words text-sm text-silver">{n.body}</p>
                  <p className="mt-1 text-xs text-dim">{nameOf(n.authorId)} · {fmtDT(n.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Activity timeline">
          <ol className="space-y-2 text-sm">
            {timeline.map((e, i) => (
              <li key={i} className="flex flex-wrap gap-x-3 gap-y-0.5 border-l-2 border-line-2 pl-3">
                <span className="mono w-full text-xs text-dim sm:w-auto">{fmtDT(e.at)}</span>
                <span className="min-w-0 break-words">{e.href ? <Link href={e.href} className="text-blue-2 hover:underline">{e.label}</Link> : <span className="text-silver">{e.label}</span>}{e.detail ? <span className="text-mute"> · {e.detail}</span> : null}</span>
              </li>
            ))}
          </ol>
          <p className="hint">Merged from sessions (sign-ins), audit records{P.cases ? ", cases" : ""}{P.finance ? ", orders" : ""}{P.support ? ", tickets" : ""}. Shows the 40 most recent events from the latest records of each kind.</p>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Audit history for this account" actions={P.audit ? <Link className="btn btn-ghost btn-sm" href={`/admin/audit?subjectType=User&subjectId=${u.id}`}>Open in audit log</Link> : undefined}>
          {auditRows.length === 0 ? <Empty>No audit records reference this account.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Most recent 30 audit records about this account</caption>
                <thead><tr><th scope="col">When</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Reason</th><th scope="col">Change</th></tr></thead>
                <tbody>
                  {auditRows.map((a) => (
                    <tr key={a.id}>
                      <td className="mono whitespace-nowrap text-xs">{fmtDT(a.createdAt)}</td>
                      <td>{nameOf(a.actorId)}{a.actorRole ? <span className="block text-xs text-dim">{a.actorRole}</span> : null}</td>
                      <td className="mono text-xs">{a.action}</td>
                      <td className="max-w-[260px] break-words text-sm text-mute">{a.reason ?? "—"}</td>
                      <td>{a.before === null && a.after === null ? <span className="text-dim">—</span> : <details><summary className="cursor-pointer text-sm text-blue-2">Before / after</summary><div className="mt-2 min-w-[280px]"><JsonDiff before={a.before} after={a.after} /></div></details>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
