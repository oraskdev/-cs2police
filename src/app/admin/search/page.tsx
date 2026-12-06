import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { Card, Empty, PageHead, fmtD, usd } from "@/components/admin/ui";

export const metadata = { title: "Search" };

type SP = Record<string, string | string[] | undefined>;

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await adminPage("admin.access");
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  const P = { users: can(user.role, "users.read"), cases: can(user.role, "cases.read"), finance: can(user.role, "finance.read"), support: can(user.role, "support.read") };
  const up = q.toUpperCase();
  const [users, cases, orders, tickets] = q.length < 2 ? [[], [], [], []] : await Promise.all([
    P.users ? db.user.findMany({
      where: { OR: [{ id: q }, { steamId: /^\d{5,20}$/.test(q) ? { contains: q } : q }, { personaName: { contains: q, mode: "insensitive" } }, { AND: [{ email: { equals: q, mode: "insensitive" } }, { emailVerifiedAt: { not: null } }] }] },
      orderBy: { createdAt: "desc" }, take: 20, select: { id: true, steamId: true, personaName: true, role: true, state: true, createdAt: true },
    }) : Promise.resolve([]),
    P.cases ? db.case.findMany({ where: { publicId: up.startsWith("CSP-") ? { startsWith: up } : up }, take: 10, orderBy: { createdAt: "desc" }, select: { id: true, publicId: true, status: true, createdAt: true, reporterId: true, removedAt: true } }) : Promise.resolve([]),
    P.finance ? db.order.findMany({ where: { publicId: up.startsWith("ORD-") ? { startsWith: up } : up }, take: 10, orderBy: { createdAt: "desc" }, select: { id: true, publicId: true, status: true, priceUsdCents: true, createdAt: true, userId: true } }) : Promise.resolve([]),
    P.support ? db.ticket.findMany({ where: { publicId: up.startsWith("T-") ? { startsWith: up } : up }, take: 10, orderBy: { createdAt: "desc" }, select: { id: true, publicId: true, subject: true, status: true, createdAt: true } }) : Promise.resolve([]),
  ]);
  const totalHits = users.length + cases.length + orders.length + tickets.length;
  const scopes = [P.users && "users", P.cases && "cases", P.finance && "orders", P.support && "tickets"].filter(Boolean).join(", ");

  return (
    <>
      <PageHead title="Search" lead={scopes ? `Your role can search: ${scopes}.` : "Your role cannot search any record type."} />
      <form method="get" action="/admin/search" role="search" className="panel mb-4 flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor="search-q">SteamID, name, internal ID, verified email, case (CSP-…), order (ORD-…) or ticket (T-…) reference</label>
          <input id="search-q" name="q" type="search" className="input" defaultValue={q} maxLength={100} />
        </div>
        <button className="btn btn-primary">Search</button>
      </form>

      {q.length < 2 ? <Empty>Enter at least 2 characters to search.</Empty> : totalHits === 0 ? <Empty>Nothing found for “{q}” in the record types your role can search. Names match partially; IDs, references and email addresses must match exactly (references also match by prefix).</Empty> : (
        <div className="space-y-4" aria-live="polite">
          {P.users && (
            <Card title={`Users (${users.length}${users.length === 20 ? "+" : ""})`} actions={<Link className="btn btn-ghost btn-sm" href={`/admin/users?q=${encodeURIComponent(q)}`}>Open in user list</Link>}>
              {users.length === 0 ? <p className="text-sm text-mute">No matching users.</p> : (
                <ul className="divide-y divide-line">
                  {users.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/admin/users/${u.id}`} className="min-w-0 break-words font-semibold text-blue-2 hover:underline">{u.personaName} <span className="mono text-xs font-normal text-dim">{u.steamId}</span></Link>
                      <span className="flex items-center gap-2">{u.role !== "USER" && <span className="badge badge-blue">{u.role.replace("_", " ")}</span>}<span className={`badge ${u.state === "ACTIVE" ? "badge-ok" : u.state === "SUSPENDED" ? "badge-danger" : ""}`}>{u.state}</span><span className="mono text-xs text-dim">{fmtD(u.createdAt)}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {P.cases && (
            <Card title={`Cases (${cases.length})`}>
              {cases.length === 0 ? <p className="text-sm text-mute">No case with that public ID.</p> : (
                <ul className="divide-y divide-line">
                  {cases.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/admin/cases?q=${c.publicId}`} className="mono font-semibold text-blue-2 hover:underline">{c.publicId}</Link>
                      <span className="flex flex-wrap items-center gap-2"><span className="badge">{c.status.replaceAll("_", " ")}</span>{c.removedAt && <span className="badge badge-danger">Removed</span>}{P.users && <Link className="text-xs text-blue-2 hover:underline" href={`/admin/users/${c.reporterId}`}>Reporter</Link>}<span className="mono text-xs text-dim">{fmtD(c.createdAt)}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {P.finance && (
            <Card title={`Orders (${orders.length})`}>
              {orders.length === 0 ? <p className="text-sm text-mute">No order with that public ID.</p> : (
                <ul className="divide-y divide-line">
                  {orders.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/admin/finance/orders?q=${o.publicId}`} className="mono font-semibold text-blue-2 hover:underline">{o.publicId}</Link>
                      <span className="flex flex-wrap items-center gap-2"><span className="badge">{o.status.replaceAll("_", " ")}</span><span className="mono text-sm">{usd(o.priceUsdCents)}</span>{P.users && <Link className="text-xs text-blue-2 hover:underline" href={`/admin/users/${o.userId}`}>Customer</Link>}<span className="mono text-xs text-dim">{fmtD(o.createdAt)}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {P.support && (
            <Card title={`Tickets (${tickets.length})`}>
              {tickets.length === 0 ? <p className="text-sm text-mute">No ticket with that reference.</p> : (
                <ul className="divide-y divide-line">
                  {tickets.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/admin/support/${t.id}`} className="min-w-0 break-words font-semibold text-blue-2 hover:underline"><span className="mono">{t.publicId}</span> · {t.subject}</Link>
                      <span className="flex items-center gap-2"><span className="badge">{t.status}</span><span className="mono text-xs text-dim">{fmtD(t.createdAt)}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </>
  );
}
