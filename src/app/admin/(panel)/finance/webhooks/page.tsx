import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { inclusiveTo } from "@/lib/admin/safety";
import { EVENT_RESULTS, displayPayload, eventWhere, retryEligibility } from "@/lib/admin/finance";
import { ResultAction } from "@/components/admin/finance/ResultAction";
import { Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Payment webhooks" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function WebhooksPage({ searchParams }: { searchParams: SP }) {
  const { user } = await adminPage("finance.read");
  const lp = listParams(await searchParams);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const result = /^[a-z_]{3,60}$/.test(g("result")) ? g("result") : undefined;
  const valid = g("valid") === "1" ? true : g("valid") === "0" ? false : undefined;
  const where = eventWhere({ result, valid, from: lp.from, to: inclusiveTo(lp.get("to"), lp.to), orderId: g("order") || undefined });
  const day = new Date(Date.now() - 86400_000);
  const data = await Promise.all([
    db.paymentEvent.findMany({ where, orderBy: { receivedAt: "desc" }, skip: lp.skip, take: lp.take, include: { order: { select: { id: true, publicId: true, status: true } } } }),
    db.paymentEvent.count({ where }),
    db.paymentEvent.groupBy({ by: ["result"], _count: { _all: true } }),
    db.paymentEvent.count({ where: { receivedAt: { gte: day } } }),
    db.paymentEvent.count({ where: { signatureValid: false } }),
    db.paymentEvent.count({ where: { result: { in: ["mismatch_needs_reconciliation", "awaiting_provider_confirmation", "unknown_order"] } } }),
    db.paymentEvent.findFirst({ where: { signatureValid: true }, orderBy: { receivedAt: "desc" }, select: { receivedAt: true } }),
  ]).catch(() => null);
  const base = "/admin/finance/webhooks";
  const params = { result, valid: g("valid"), from: g("from"), to: g("to"), order: g("order"), size: g("size") };
  const filtered = Object.entries(params).some(([k, v]) => k !== "size" && !!v);
  const manage = can(user.role, "finance.manage");
  const noManage = manage ? undefined : "Requires the finance.manage permission.";
  const results = [...new Set([...EVENT_RESULTS, ...(data ? data[2].map((r) => r.result) : [])])].sort();

  return (
    <>
      <PageHead title="Payment webhooks" lead="Every notification received from the payment provider, with the signature check and what we did with it. Payloads are stored redacted; signatures and secrets are never stored or shown." actions={<Link href="/admin/finance" className="btn btn-ghost btn-sm">← Finance overview</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Received (24h)" value={data ? data[3] : null} href={`${base}?from=${day.toISOString().slice(0, 10)}`} sub={data ? (data[6] ? `Last valid: ${fmtDT(data[6].receivedAt)}` : "No valid webhook received yet") : undefined} />
        <Kpi label="Invalid signature" value={data ? data[4] : null} href={`${base}?valid=0`} sub="Rejected, never applied" />
        <Kpi label="Needs attention" value={data ? data[5] : null} href={`${base}?result=mismatch_needs_reconciliation`} sub="Mismatch, unconfirmed or unknown order" />
        <Kpi label="All events" value={data ? data[2].reduce((a, r) => a + r._count._all, 0) : null} href={base} />
      </div>
      <FilterBar action={base}>
        <F label="Result" name="result"><select id="f-result" name="result" className="select" defaultValue={result ?? ""}><option value="">Any</option>{results.map((r) => <option key={r} value={r}>{r}</option>)}</select></F>
        <F label="Signature" name="valid"><select id="f-valid" name="valid" className="select" defaultValue={g("valid")}><option value="">Any</option><option value="1">Valid</option><option value="0">Invalid</option></select></F>
        <F label="Received from (UTC)" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={g("from")} /></F>
        <F label="Received to (UTC)" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={g("to")} /></F>
        <F label="Order (internal id)" name="order"><input id="f-order" name="order" className="input mono" defaultValue={g("order")} maxLength={40} /></F>
      </FilterBar>

      {data === null ? <Empty>Webhook history could not be loaded from the database. This is an error, not an empty history.</Empty> : data[0].length === 0 ? (
        <Empty>{filtered ? "No webhook events match these filters." : "No webhook has been received from the payment provider yet."}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Payment provider webhook events, newest first</caption>
            <thead><tr><th scope="col">Received</th><th scope="col">Signature</th><th scope="col">Result</th><th scope="col">Order</th><th scope="col">Provider status</th><th scope="col">Redacted payload</th><th scope="col">Action</th></tr></thead>
            <tbody>
              {data[0].map((e) => {
                const el = retryEligibility(e, e.order);
                const pl = displayPayload(e.payloadRedacted) as Record<string, unknown> | null;
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-mute">{fmtDT(e.receivedAt)}{e.processedAt ? "" : <span className="block text-xs text-dim">not marked processed</span>}</td>
                    <td>{e.signatureValid ? <span className="badge badge-ok">Valid</span> : <span className="badge badge-danger">Invalid</span>}</td>
                    <td className="mono">{e.result}</td>
                    <td>{e.order ? <><Link className="mono text-blue-2 hover:underline" href={`/admin/finance/orders/${e.order.id}`}>{e.order.publicId}</Link><span className="block text-xs text-mute">{e.order.status.replace("_", " ")}</span></> : <span className="text-dim">No matching order</span>}</td>
                    <td className="mono">{typeof pl?.payment_status === "string" ? pl.payment_status : "—"}</td>
                    <td className="min-w-[200px]"><details><summary className="cursor-pointer text-blue-2">Show</summary><pre className="mono mt-1 max-h-56 max-w-[70vw] overflow-auto rounded-lg border border-line bg-ink p-2 text-xs text-mute">{JSON.stringify(pl, null, 2)}</pre></details></td>
                    <td><ResultAction small label="Replay-safe retry" url={`/api/admin/finance/webhooks/${e.id}/retry`} disabled={!manage || !el.ok} disabledReason={noManage ?? el.reason} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={lp.page} size={lp.size} total={data[1]} base={base} params={params} />}
      <p className="mt-4 max-w-3xl text-xs text-dim">“Replay-safe retry” is available for a validly signed event whose order is not yet confirmed. It does not re-apply the stored payload: it asks the provider for the payment’s current state and fulfils only if the provider reports finished and everything matches. Running it twice has the same effect as running it once.</p>
    </>
  );
}
