import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { REFUND_REFUSAL, dec, displayPayload, reconciliationReasons, refundRequestAllowed, retryEligibility } from "@/lib/admin/finance";
import { ActionButton } from "@/components/admin/ActionButton";
import { ResultAction } from "@/components/admin/finance/ResultAction";
import { statusTone } from "@/components/admin/finance/status";
import { Card, Empty, PageHead, fmtDT, usd } from "@/components/admin/ui";

export const metadata = { title: "Order" };

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-[190px_minmax(0,1fr)]"><dt className="text-sm text-dim">{k}</dt><dd className="min-w-0 break-words text-sm text-silver">{children}</dd></div>;
}
const none = <span className="text-dim">—</span>;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await adminPage("finance.read");
  const { id } = await params;
  const o = await db.order.findUnique({ where: { id }, include: { user: { select: { id: true, personaName: true, steamId: true, state: true, restrictCheckout: true } }, events: { orderBy: { receivedAt: "desc" }, take: 50 } } });
  if (!o) notFound();
  const [ents, kase, tickets] = await Promise.all([
    db.entitlement.findMany({ where: { userId: o.userId, product: o.product }, orderBy: { startsAt: "desc" }, take: 20 }),
    o.caseId ? db.case.findUnique({ where: { id: o.caseId }, select: { id: true, publicId: true, enhanced: true, removedAt: true } }) : null,
    db.ticket.findMany({ where: { userId: o.userId, category: "refund", subject: { contains: o.publicId } }, select: { publicId: true, status: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 5 }),
  ]);
  const manage = can(user.role, "finance.manage");
  const noManage = manage ? undefined : "Requires the finance.manage permission.";
  const api = `/api/admin/finance/orders/${o.id}`;
  const why = reconciliationReasons(o);
  const now = new Date();
  const active = (e: (typeof ents)[number]) => !e.revokedAt && (!e.expiresAt || e.expiresAt > now);
  const refundOk = refundRequestAllowed(o);
  const canCases = can(user.role, "cases.read");

  return (
    <>
      <PageHead
        title={`Order ${o.publicId}`}
        lead="The status follows the payment provider. It can only change through a provider webhook, a provider re-check, or the refund workflow below. It cannot be edited by hand."
        actions={<Link href="/admin/finance/orders" className="btn btn-ghost btn-sm">← All orders</Link>}
      />
      {why.length > 0 && <p className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]" role="status"><strong>Needs reconciliation:</strong> {why.join(" · ")}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Order">
          <dl>
            <Row k="Status"><span className={`badge ${statusTone(o.status)}`}>{o.status.replace("_", " ")}</span></Row>
            <Row k="Customer"><Link className="text-blue-2 hover:underline" href={`/admin/users/${o.user.id}`}>{o.user.personaName}</Link> <span className="mono text-mute">{o.user.steamId}</span>{o.user.state !== "ACTIVE" && <span className="badge badge-warn ml-2">{o.user.state}</span>} · <Link className="text-blue-2 hover:underline" href={`/admin/finance/orders?user=${o.user.id}`}>their orders</Link></Row>
            <Row k="Product">{o.product}</Row>
            <Row k="Case">{kase ? (canCases ? <Link prefetch={false} className="mono text-blue-2 hover:underline" href={`/admin/cases/${kase.id}`}>{kase.publicId}</Link> : <span className="mono">{kase.publicId}</span>) : o.caseId ? <span className="text-mute">Deleted case</span> : none}{kase && <span className="text-mute"> · {kase.enhanced ? "enhanced" : "not enhanced"}{kase.removedAt ? " · removed" : ""}</span>}</Row>
            <Row k="USD price"><span className="mono">{usd(o.priceUsdCents)}</span> <span className="text-dim">(fixed when the order was created)</span></Row>
            <Row k="Created">{fmtDT(o.createdAt)}</Row>
            <Row k="Confirmed">{fmtDT(o.confirmedAt)}</Row>
            <Row k="Last updated">{fmtDT(o.updatedAt)}</Row>
            <Row k="Channel / country">{o.channel ?? "Unknown"} / {o.country ?? "Unknown"}</Row>
            <Row k="Internal id"><span className="mono text-mute">{o.id}</span></Row>
          </dl>
        </Card>
        <Card title="Payment (from the provider)">
          <dl>
            <Row k="Pay currency"><span className="mono uppercase">{o.payCurrency ?? "—"}</span></Row>
            <Row k="Pay amount (invoiced)"><span className="mono">{dec(o.payAmount) ?? "—"}</span></Row>
            <Row k="Actually paid"><span className="mono">{dec(o.actuallyPaid) ?? "—"}</span></Row>
            <Row k="Fees">{o.feeAmount ? <span className="mono">{dec(o.feeAmount)} {o.feeCurrency ?? ""}</span> : <span className="text-dim">Not supplied by the provider</span>}</Row>
            <Row k="Outcome amount">{o.outcomeAmount ? <span className="mono">{dec(o.outcomeAmount)} {o.outcomeCurrency ?? ""}</span> : none}</Row>
            <Row k="Tx id (pay-in hash)">{o.txId ? <span className="mono break-all">{o.txId}</span> : none}</Row>
            <Row k="Provider invoice id">{o.providerInvoiceId ? <span className="mono">{o.providerInvoiceId}</span> : <span className="text-dim">No invoice was issued</span>}</Row>
            <Row k="Provider payment id">{o.providerPaymentId ? <span className="mono">{o.providerPaymentId}</span> : <span className="text-dim">None yet (assigned when the customer starts paying)</span>}</Row>
          </dl>
          <div className="mt-4">
            <ResultAction label="Re-check with provider" url={`${api}/recheck`} disabled={!manage || !o.providerPaymentId} disabledReason={noManage ?? "No provider payment id yet, so there is nothing to check. One is assigned when the customer starts paying the invoice."} />
            <p className="hint">Asks NOWPayments for the payment’s current state. The order is fulfilled only if the provider reports “finished” and the order id, price, currency and paid amount all match. Otherwise nothing changes.</p>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Reconciliation notes">
          {o.reconcileNote ? <p className="whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-sm text-silver">{o.reconcileNote}</p> : <p className="text-sm text-mute">No reconciliation notes.</p>}
          <div className="mt-3 flex flex-wrap gap-3">
            <ActionButton label="Add reconciliation note" url={`${api}/note`} payload={{ action: "add" }} fields={[{ name: "note", label: "Note (what you checked or agreed with the customer)", type: "textarea", required: true }]} disabled={!manage} disabledReason={noManage} />
            <ActionButton label="Mark reconciled (clear notes)" url={`${api}/note`} payload={{ action: "clear" }} reason confirm="Clear the notes so this order leaves the reconciliation queue? The note text stays in the audit log. The payment status is not changed." disabled={!manage || !o.reconcileNote} disabledReason={noManage ?? "There are no notes to clear."} />
          </div>
        </Card>

        <Card title="Refund workflow">
          <p className="text-sm text-mute">{REFUND_REFUSAL} Recording it revokes the entitlement.</p>
          {tickets.length > 0 && <p className="mt-2 text-sm text-silver">Support ticket{tickets.length === 1 ? "" : "s"}: {tickets.map((t, i) => <span key={t.publicId}>{i > 0 && ", "}{can(user.role, "support.read") ? <Link className="mono text-blue-2 hover:underline" href={`/admin/support?q=${t.publicId}`}>{t.publicId}</Link> : <span className="mono">{t.publicId}</span>} ({t.status})</span>)}</p>}
          <div className="mt-3 flex flex-wrap gap-3">
            {o.status === "REFUND_REQUESTED"
              ? <ActionButton label="Cancel refund request" url={`${api}/refund`} payload={{ action: "cancel" }} reason confirm="Withdraw the refund request? The order returns to the status it had before the request (taken from the audit log)." disabled={!manage} disabledReason={noManage} />
              : <ActionButton label="Mark refund requested" url={`${api}/refund`} payload={{ action: "request" }} reason confirm="Mark that a refund has been requested? No money moves. The status becomes REFUND REQUESTED and a refund ticket is opened (or updated) for the customer. The entitlement stays active until the refund is recorded." disabled={!manage || o.status === "REFUNDED" || !refundOk} disabledReason={noManage ?? (o.status === "REFUNDED" ? "Already refunded." : "Only possible when funds were received on this order.")} />}
            <ActionButton label="Record refund completed at provider" tone="danger" url={`${api}/refund`} payload={{ action: "complete" }} reason confirm="This first asks the provider for the payment’s state. It is recorded only if the provider reports “refunded”; otherwise it is refused and nothing changes. On success the entitlement is revoked." successText="Refund verified with the provider and recorded." disabled={!manage || o.status === "REFUNDED" || !o.providerPaymentId} disabledReason={noManage ?? (o.status === "REFUNDED" ? "Already recorded as refunded." : "No provider payment id, so a refund cannot be verified with the provider.")} />
          </div>
        </Card>
      </div>

      <div className="mt-4">
        <Card title={`Entitlements for this customer (${o.product})`}>
          {ents.length === 0 ? <Empty>This customer has no entitlement for this product.</Empty> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Source</th><th scope="col">State</th><th scope="col">Starts</th><th scope="col">Expires</th><th scope="col">Reason</th><th scope="col">Action</th></tr></thead>
              <tbody>{ents.map((e) => (
                <tr key={e.id}>
                  <td>{e.source === "ORDER" ? (e.orderId === o.id ? "This order" : "Another order") : "Staff grant"}</td>
                  <td>{e.revokedAt ? <span className="badge badge-danger">Revoked</span> : active(e) ? <span className="badge badge-ok">Active</span> : <span className="badge">Expired</span>}</td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(e.startsAt)}</td>
                  <td className="whitespace-nowrap text-mute">{e.expiresAt ? fmtDT(e.expiresAt) : "No expiry"}</td>
                  <td className="min-w-[200px] break-words text-mute">{e.revokedAt ? `Revoked ${fmtDT(e.revokedAt)}: ${e.revokeReason ?? "no reason recorded"}` : e.reason ?? "—"}</td>
                  <td>{e.revokedAt ? <span className="text-xs text-dim">Already revoked</span> : <ActionButton small tone="danger" label="Revoke" url={`${api}/entitlement`} payload={{ action: "revoke", entitlementId: e.id }} reason confirm="Revoke this entitlement? The linked case loses its Enhanced status. The payment status is not changed." disabled={!manage} disabledReason={noManage} />}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <div className="mt-3">
            <ActionButton label="Grant entitlement" url={`${api}/entitlement`} payload={{ action: "grant" }} reason confirm={`Grant ${o.user.personaName} an Enhanced Report entitlement without payment${kase ? ` for case ${kase.publicId}` : ""}? This is a staff grant; it does not mark the order as paid.`} disabled={!manage || o.user.state === "DELETED"} disabledReason={noManage ?? "The customer account was deleted."} />
          </div>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Webhook history for this order" actions={<Link className="btn btn-ghost btn-sm" href={`/admin/finance/webhooks?order=${o.id}`}>Open in webhooks</Link>}>
          {o.events.length === 0 ? <Empty>No provider webhook has been received for this order.</Empty> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Received</th><th scope="col">Signature</th><th scope="col">Result</th><th scope="col">Provider status</th><th scope="col">Redacted payload</th><th scope="col">Action</th></tr></thead>
              <tbody>{o.events.map((e) => {
                const el = retryEligibility(e, o);
                const pl = displayPayload(e.payloadRedacted) as Record<string, unknown> | null;
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-mute">{fmtDT(e.receivedAt)}</td>
                    <td>{e.signatureValid ? <span className="badge badge-ok">Valid</span> : <span className="badge badge-danger">Invalid</span>}</td>
                    <td className="mono">{e.result}</td>
                    <td className="mono">{typeof pl?.payment_status === "string" ? pl.payment_status : "—"}</td>
                    <td className="min-w-[200px]"><details><summary className="cursor-pointer text-blue-2">Show</summary><pre className="mono mt-1 max-h-56 max-w-[70vw] overflow-auto rounded-lg border border-line bg-ink p-2 text-xs text-mute">{JSON.stringify(pl, null, 2)}</pre></details></td>
                    <td><ResultAction small label="Replay-safe retry" url={`/api/admin/finance/webhooks/${e.id}/retry`} disabled={!manage || !el.ok} disabledReason={noManage ?? el.reason} /></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
          <p className="hint">A retry never re-applies the stored payload. It asks the provider for the payment’s current state, exactly like “Re-check with provider”.</p>
        </Card>
      </div>
      {can(user.role, "audit.read") && <p className="mt-4 text-sm"><Link className="text-blue-2 hover:underline" href={`/admin/audit?subjectType=Order&subjectId=${o.id}`}>Audit trail for this order →</Link></p>}
    </>
  );
}
