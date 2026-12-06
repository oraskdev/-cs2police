import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { STAFF_ROLES } from "@/lib/rbac";
import { ROLES } from "@/lib/admin/users";
import { Card, Empty, JsonDiff, PageHead, fmtD, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Staff & roles" };

export default async function StaffPage() {
  const { user: me } = await adminPage("staff.manage");
  const staff = await db.user.findMany({ where: { role: { not: "USER" } }, orderBy: [{ role: "desc" }, { personaName: "asc" }], select: { id: true, steamId: true, personaName: true, role: true, state: true, totpEnabledAt: true, lastActiveAt: true, lastLoginAt: true } });
  const activeOwners = staff.filter((s) => s.role === "OWNER" && s.state === "ACTIVE").length;
  // Privileged actions: everything written to the audit log by a staff role (system and ordinary-user entries are excluded).
  const recent = await db.auditLog.findMany({ where: { actorRole: { in: STAFF_ROLES } }, orderBy: { createdAt: "desc" }, take: 40 });
  const actors = await db.user.findMany({ where: { id: { in: [...new Set(recent.map((r) => r.actorId).filter((x): x is string => !!x))] } }, select: { id: true, personaName: true } });
  const nameOf = (id: string | null) => (id ? actors.find((a) => a.id === id)?.personaName ?? id : "System");

  return (
    <>
      <PageHead title="Staff & roles" lead="Who can access the admin area, with what role, and what they did recently. Role changes require a reason and a fresh authenticator code, end the person's sessions, and are audited." />

      <Card title="Promote a user to staff">
        <p className="mb-3 text-sm text-mute">The person must already have signed in with Steam once. After promotion they enrol their own authenticator app at first admin sign-in; no secret is ever shown here.</p>
        <ActionButton
          label="Promote by SteamID" url="/api/admin/staff" reason tone="primary"
          confirm="Give an existing account a staff role. Their current sessions are ended so the new role applies at next sign-in."
          fields={[
            { name: "steamId", label: "SteamID64 (17 digits)", required: true, placeholder: "7656119…" },
            { name: "role", label: "Staff role", type: "select", options: STAFF_ROLES.filter((r) => r !== "OWNER"), required: true },
          ]}
        />
      </Card>

      <div className="mt-4">
        <Card title={`Staff (${staff.length})`}>
          {staff.length === 0 ? <Empty>No staff accounts exist.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Staff accounts with role, two-factor status and last activity</caption>
                <thead><tr><th scope="col">Staff member</th><th scope="col">Role</th><th scope="col">State</th><th scope="col">Two-factor</th><th scope="col">Last active</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {staff.map((s) => {
                    const self = s.id === me.id;
                    const lastOwner = s.role === "OWNER" && s.state === "ACTIVE" && activeOwners <= 1;
                    return (
                      <tr key={s.id}>
                        <th scope="row" className="!normal-case !tracking-normal"><Link href={`/admin/users/${s.id}`} className="text-sm font-semibold text-silver hover:text-blue-2">{s.personaName}</Link><span className="mono block text-xs font-normal text-dim">{s.steamId}</span>{self && <span className="badge mt-1">You</span>}</th>
                        <td><span className="badge badge-blue">{s.role.replace("_", " ")}</span></td>
                        <td><span className={`badge ${s.state === "ACTIVE" ? "badge-ok" : "badge-danger"}`}>{s.state}</span></td>
                        <td>{s.totpEnabledAt ? <span className="badge badge-ok">Enrolled {fmtD(s.totpEnabledAt)}</span> : <span className="badge badge-warn">Not enrolled</span>}</td>
                        <td className="mono whitespace-nowrap text-xs">{fmtDT(s.lastActiveAt)}</td>
                        <td>
                          <span className="flex flex-wrap items-start gap-2">
                            <ActionButton
                              label="Change role" url={`/api/admin/staff/${s.id}/role`} reason small
                              confirm={`Current role: ${s.role}. Choose USER to remove staff access. All of this person's sessions are ended.`}
                              fields={[{ name: "role", label: "New role", type: "select", options: ROLES.filter((r) => r !== s.role && r !== "OWNER"), required: true }]}
                              disabled={self || lastOwner} disabledReason={self ? "You cannot change your own role." : "The last OWNER cannot be demoted."}
                            />
                            <ActionButton
                              label="Reset 2FA" url={`/api/admin/staff/${s.id}/reset-2fa`} reason small tone="danger"
                              confirm="Clear this person's authenticator enrolment and end their sessions? They must enrol a new authenticator at next admin sign-in."
                              disabled={self || !s.totpEnabledAt} disabledReason={self ? "You cannot reset your own two-factor authentication." : "No authenticator is enrolled, so there is nothing to reset."}
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Recent privileged actions" actions={<Link href="/admin/audit" className="btn btn-ghost btn-sm">Full audit log</Link>}>
          {recent.length === 0 ? <Empty>No staff actions have been recorded yet.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">The 40 most recent audit records written by staff</caption>
                <thead><tr><th scope="col">When</th><th scope="col">Staff member</th><th scope="col">Action</th><th scope="col">Subject</th><th scope="col">Reason</th><th scope="col">Change</th></tr></thead>
                <tbody>
                  {recent.map((a) => (
                    <tr key={a.id}>
                      <td className="mono whitespace-nowrap text-xs">{fmtDT(a.createdAt)}</td>
                      <td><Link className="text-blue-2 hover:underline" href={`/admin/audit?actor=${a.actorId}`}>{nameOf(a.actorId)}</Link><span className="block text-xs text-dim">{a.actorRole}</span></td>
                      <td className="mono text-xs">{a.action}</td>
                      <td className="text-xs">{a.subjectType === "User" && a.subjectId && a.subjectId !== "bulk" && a.subjectId !== "list" ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${a.subjectId}`}>User {a.subjectId}</Link> : `${a.subjectType ?? "—"} ${a.subjectId ?? ""}`}</td>
                      <td className="max-w-[240px] break-words text-sm text-mute">{a.reason ?? "—"}</td>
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
