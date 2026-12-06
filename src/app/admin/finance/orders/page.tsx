import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { inclusiveTo } from "@/lib/admin/safety";
import { ORDER_STATUSES, dec, orderWhere, reconciliationReasons } from "@/lib/admin/finance";
import { Empty, F, FilterBar, PageHead, Pager, fmtDT, usd } from "@/components/admin/ui";

export const metadata = { title: "Orders" };

type SP = Promise<Record<string, string | string[] | undefined>>;
export const statusTone = (s: OrderStatus) => (s === "CONFIRMED" ? "badge-ok" : s === "FAILED" || s === "EXPIRED" ? "badge-danger" : s === "REFUNDED" || s === "REFUND_REQUESTED" || s === "PARTIALLY_PAID" ? "badge-warn" : "badge-blue");
const short = (v: string | null, n = 14) => (v ? (v.length > n ? `${v.slice(0, n)}…` : v) : "—");

export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  const { user } = await adminPage("finance.read");
  const lp = listParams(await searchParams);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const status = ORDER_STATUSES.includes(g("status") as OrderStatus) ? (g("status") as OrderStatus) : undefined;
  const byConfirmed = g("by") === "confirmed";
  const currency = /^[a-z0-9]{2,12}$/i.test(g("currency")) ? g("currency").toLowerCase() : undefined;
  const where = orderWhere({ status, pending: g("pending") === "1", from: lp.from, to: inclusiveTo(lp.get("to"), lp.to), dateField: byConfirmed ? "confirmedAt" : "createdAt", currency, userId: g("user") || undefined, reconcile: g("reconcile") === "1", q: lp.q || undefined });
  const data = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: lp.skip, take: lp.take, include: { user: { select: { id: true, personaName: true } } } }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["payCurrency"], _count: { _all: true } }),
  ]).catch(() => null);
  const base = "/admin/finance/orders";
  const params = { status, pending: g("pending"), from: g("from"), to: g("to"), by: byConfirmed ? "confirmed" : "", currency, user: g("user"), reconcile: g("reconcile"), q: lp.q, size: g("size") };
  const filtered = Object.entries(params).some(([k, v]) => k !== "size" && !!v);
  const canExport = can(user.role, "finance.export");
  const currencies = data ? data[2].map((c) => c.payCurrency).filter((c): c is string => !!c).sort() : [];

  return (
    <>
      <PageHead title="Orders & invoices" lead="Every order with its provider invoice and payment. Statuses are set only by the payment provider (webhook or re-check) and by the refund workflow; they cannot be edited here." actions={<Link href="/admin/finance" className="btn btn-ghost btn-sm">← Finance overview</Link>} />

      <FilterBar action={base}>
        <F label="Order / payment / invoice / tx id" name="q"><input id="f-q" name="q" className="input mono" defaultValue={lp.q} maxLength={100} /></F>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status ?? ""}><option value="">Any</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></F>
        <F label="Awaiting payment" name="pending"><select id="f-pending" name="pending" className="select" defaultValue={g("pending")}><option value="">Any</option><option value="1">Pending only</option></select></F>
        <F label="Date field" name="by"><select id="f-by" name="by" className="select" defaultValue={byConfirmed ? "confirmed" : ""}><option value="">Created</option><option value="confirmed">Confirmed</option></select></F>
        <F label="From (UTC)" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={g("from")} /></F>
        <F label="To (UTC)" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={g("to")} /></F>
        <F label="Pay currency" name="currency"><select id="f-currency" name="currency" className="select" defaultValue={currency ?? ""}><option value="">Any</option>{currencies.map((c) => <option key={c} value={c.toLowerCase()}>{c.toUpperCase()}</option>)}</select></F>
        <F label="User (internal id)" name="user"><input id="f-user" name="user" className="input mono" defaultValue={g("user")} maxLength={40} /></F>
        <F label="Reconciliation" name="reconcile"><select id="f-reconcile" name="reconcile" className="select" defaultValue={g("reconcile")}><option value="">Any</option><option value="1">Needs reconciliation</option></select></F>
      </FilterBar>

      {data === null ? <Empty>Orders could not be loaded from the database. This is an error, not an empty list.</Empty> : data[0].length === 0 ? (
        <Empty>{filtered ? "No orders match these filters." : "No orders have been created yet."}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Orders, newest first</caption>
            <thead><tr><th scope="col">Order</th><th scope="col">User</th><th scope="col">Status</th><th scope="col">USD price</th><th scope="col">Currency</th><th scope="col">Pay amount</th><th scope="col">Actually paid</th><th scope="col">Fee</th><th scope="col">Outcome</th><th scope="col">Tx id</th><th scope="col">Invoice / payment id</th><th scope="col">Created</th><th scope="col">Confirmed</th></tr></thead>
            <tbody>
              {data[0].map((o) => {
                const why = reconciliationReasons(o);
                return (
                  <tr key={o.id}>
                    <td><Link href={`${base}/${o.id}`} className="mono font-semibold text-blue-2 hover:underline">{o.publicId}</Link>{why.length > 0 && <span className="badge badge-warn ml-2" title={why.join(" · ")}>Reconcile</span>}</td>
                    <td><Link href={`/admin/users/${o.userId}`} className="text-blue-2 hover:underline">{o.user.personaName}</Link></td>
                    <td><span className={`badge ${statusTone(o.status)}`}>{o.status.replace("_", " ")}</span></td>
                    <td className="mono">{usd(o.priceUsdCents)}</td>
                    <td className="mono uppercase">{o.payCurrency ?? "—"}</td>
                    <td className="mono">{dec(o.payAmount) ?? "—"}</td>
                    <td className="mono">{dec(o.actuallyPaid) ?? "—"}</td>
                    <td className="mono whitespace-nowrap">{o.feeAmount ? `${dec(o.feeAmount)} ${o.feeCurrency ?? ""}` : <span className="text-dim" title="The provider did not supply a fee">—</span>}</td>
                    <td className="mono whitespace-nowrap">{o.outcomeAmount ? `${dec(o.outcomeAmount)} ${o.outcomeCurrency ?? ""}` : "—"}</td>
                    <td className="mono" title={o.txId ?? undefined}>{short(o.txId)}</td>
                    <td className="mono whitespace-nowrap text-mute">{o.providerInvoiceId ?? "—"} / {o.providerPaymentId ?? "—"}</td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(o.createdAt)}</td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(o.confirmedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={lp.page} size={lp.size} total={data[1]} base={base} params={params} />}

      <section className="panel mt-6 p-4" aria-labelledby="exp-h">
        <h2 id="exp-h" className="display text-lg font-semibold">Accounting export (CSV)</h2>
        <p className="mt-1 max-w-3xl text-sm text-mute">Orders created in a date range (UTC, inclusive): order id, date, user internal id, product, USD price, status, pay currency, pay amount, actually paid, fee, outcome, tx id, confirmed at. No names, SteamIDs or emails. Each export is recorded in the audit log.</p>
        {canExport ? (
          <form method="get" action="/api/admin/finance/orders/export" className="mt-3 flex flex-wrap items-end gap-3">
            <F label="From" name="exp-from"><input id="f-exp-from" name="from" type="date" className="input" defaultValue={g("from")} required /></F>
            <F label="To" name="exp-to"><input id="f-exp-to" name="to" type="date" className="input" defaultValue={g("to")} required /></F>
            <F label="Status" name="exp-status"><select id="f-exp-status" name="status" className="select" defaultValue={status ?? ""}><option value="">All statuses</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></F>
            <button className="btn btn-primary btn-sm">Download CSV</button>
          </form>
        ) : (
          <p className="mt-3"><button type="button" className="btn btn-ghost btn-sm" disabled aria-disabled="true">Download CSV</button> <span className="text-xs text-dim">Requires the finance.export permission.</span></p>
        )}
      </section>
    </>
  );
}
