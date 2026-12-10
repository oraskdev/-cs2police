import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { supportStaff, ticketWhere, TICKET_CATEGORIES, TICKET_STATUSES } from "@/lib/admin/support";
import { Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Support inbox" };

type SP = Record<string, string | string[] | undefined>;

export default async function SupportPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await adminPage("support.read");
  const lp = listParams(await searchParams);
  const f = { q: lp.q || undefined, status: lp.get("status"), category: lp.get("category"), assignee: lp.get("assignee") };
  const where = ticketWhere(f, user.id);
  const [tickets, total, staff, open, pending, mine, unassigned, appeals] = await Promise.all([
    db.ticket.findMany({ where, orderBy: { updatedAt: "desc" }, skip: lp.skip, take: lp.take, include: { user: { select: { id: true, personaName: true } }, _count: { select: { messages: true } } } }),
    db.ticket.count({ where }),
    supportStaff(),
    db.ticket.count({ where: { status: "OPEN" } }),
    db.ticket.count({ where: { status: "PENDING" } }),
    db.ticket.count({ where: { assigneeId: user.id, status: { not: "CLOSED" } } }),
    db.ticket.count({ where: { assigneeId: null, status: "OPEN" } }),
    db.ticket.count({ where: { category: "appeal", status: "OPEN" } }),
  ]);
  const staffName = (id: string | null) => (id ? staff.find((s) => s.id === id)?.personaName ?? "Former staff" : null);
  const filtered = !!(f.q || f.status || f.category || f.assignee);

  return (
    <>
      <PageHead title="Support inbox" lead="Review contact requests and incoming partnership emails. Staff replies are saved on each ticket." actions={<Link href="/admin/support?category=partnership" className="btn btn-ghost btn-sm">Partnership inbox</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Open" value={open} href="/admin/support?status=OPEN" sub="Waiting for staff" />
        <Kpi label="Pending" value={pending} href="/admin/support?status=PENDING" sub="Replied, waiting for user" />
        <Kpi label="Open & unassigned" value={unassigned} href="/admin/support?status=OPEN&assignee=none" />
        <Kpi label="Open appeals" value={appeals} href="/admin/support?status=OPEN&category=appeal" />
        <Kpi label="Assigned to me" value={mine} href="/admin/support?assignee=me" sub="Includes closed in list" />
      </div>
      <FilterBar action="/admin/support">
        <F label="Search" name="q"><input id="f-q" name="q" className="input" defaultValue={lp.q} placeholder="Reference, subject, user" /></F>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={f.status ?? ""}><option value="">Any</option>{TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></F>
        <F label="Category" name="category"><select id="f-category" name="category" className="select" defaultValue={f.category ?? ""}><option value="">Any</option>{TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></F>
        <F label="Assignee" name="assignee"><select id="f-assignee" name="assignee" className="select" defaultValue={f.assignee ?? ""}><option value="">Anyone</option><option value="me">Me</option><option value="none">Unassigned</option>{staff.filter((s) => s.id !== user.id).map((s) => <option key={s.id} value={s.id}>{s.personaName}</option>)}</select></F>
      </FilterBar>
      {tickets.length === 0 ? <Empty>{filtered ? "No tickets match these filters." : "The inbox is empty: no support messages have been received."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Support tickets, most recently updated first</caption>
            <thead><tr><th scope="col">Ticket</th><th scope="col">Status</th><th scope="col">Category</th><th scope="col">From</th><th scope="col">Assignee</th><th scope="col">Messages</th><th scope="col">Updated</th></tr></thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <th scope="row" className="!normal-case !tracking-normal"><Link href={`/admin/support/${t.id}`} className="block min-h-10 min-w-[180px] text-sm font-semibold text-silver hover:text-blue-2"><span className="mono text-xs text-blue-2">{t.publicId}</span><span className="block break-words">{t.subject}</span></Link></th>
                  <td><span className={`badge ${t.status === "OPEN" ? "badge-warn" : t.status === "PENDING" ? "badge-blue" : ""}`}>{t.status}</span></td>
                  <td><span className="badge">{t.category}</span></td>
                  <td className="text-sm">{t.user ? t.user.personaName : <span className="text-mute">Not signed in</span>}{t.email ? <span className="block text-xs text-dim">has email</span> : <span className="block text-xs text-dim">no email</span>}</td>
                  <td className="text-sm">{staffName(t.assigneeId) ?? <span className="text-mute">Unassigned</span>}</td>
                  <td className="mono">{t._count.messages}</td>
                  <td className="mono whitespace-nowrap text-xs">{fmtDT(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/support" params={{ q: lp.q || undefined, status: f.status, category: f.category, assignee: f.assignee, size: lp.get("size") }} />
    </>
  );
}
