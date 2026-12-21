import { isPass, HUB } from "@/lib/predictions/plan";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/guard";
import { db } from "@/lib/db";
import { Crumbs, Notice } from "@/components/ui";
import { OrderRefresh } from "@/components/account/OrderRefresh";
import { ORDER_STATUS, PRODUCT_LABEL } from "@/components/account/orderStatus";

export const metadata = { title: "Order status" };

const fmtDT = (d: Date) => d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
/** Trims trailing zeros of a Decimal for display without converting through floating point. */
const amount = (d: { toString(): string } | null) => (d === null ? null : d.toString().includes(".") ? d.toString().replace(/0+$/, "").replace(/\.$/, "") : d.toString());

export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!/^ORD-[A-Z0-9]{6,16}$/.test(orderId)) notFound();
  const { user } = await pageUser(`/checkout/${orderId}`);
  // Object-level check: an order is only ever loaded together with its owner id. Anyone else gets a 404.
  const o = await db.order.findFirst({ where: { publicId: orderId, userId: user.id } });
  if (!o) notFound();
  const c = o.caseId ? await db.case.findFirst({ where: { id: o.caseId, reporterId: user.id, removedAt: null } }) : null;

  const pass = isPass(o.product);
  const st = { ...ORDER_STATUS[o.status] };
  if (pass && o.status === "CONFIRMED") {
    st.label = "Paid";
    st.detail = "Your prepaid month has been credited. See your prediction dashboard for access dates.";
  }
  if (pass && o.status === "REFUNDED") st.detail = "This payment was refunded and its prediction pass was revoked.";
  const period = !pass && c ? await db.entitlement.findFirst({ where: { orderId: o.id, caseId: c.id, userId: user.id } }) : null;
  const paid = o.status === "CONFIRMED";
  // Only link out to the payment provider's own hosted invoice.
  const invoice = st.payable && o.invoiceUrl && /^https:\/\/(sandbox\.)?nowpayments\.io\//.test(o.invoiceUrl) ? o.invoiceUrl : null;
  const cur = o.payCurrency?.toUpperCase() ?? null;
  const supportHref = "/contact";

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Dashboard", href: "/dashboard" }, { name: "Payments", href: "/dashboard?tab=payments" }, { name: o.publicId }]} />
      <header className="mt-5">
        <p className="eyebrow">Order</p>
        <h1 className="mono mt-1 break-all text-3xl font-bold md:text-4xl">{o.publicId}</h1>
      </header>

      {paid && c && (
        <div className="mt-6">
          <p>Enhanced Report · Private case <Link className="underline" href={`/cases/${c.publicId}`}>{c.publicId}</Link></p>
          {period && <p>Monitoring period in UTC · {fmtDT(period.startsAt)} – {period.expiresAt ? fmtDT(period.expiresAt) : "No end date"}</p>}
          <p>Payment does not send a report. You submit it in CS2 or on Steam.</p>
          <a className="btn btn-ghost mt-3" href={`https://steamcommunity.com/profiles/${c.targetSteamId}`} rel="noreferrer" target="_blank">Open Steam profile</a>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="panel p-4 sm:p-5" aria-labelledby="st-h">
            <h2 id="st-h" className="sr-only">Status</h2>
            <div role="status" aria-live="polite">
              <span className={`badge !whitespace-normal ${st.tone}`}>{paid ? "Paid" : st.pending ? "Pending — not paid" : "Closed"}</span>
              <p className="display mt-3 text-2xl font-bold text-silver">{st.label}</p>
              <p className="mt-2 max-w-2xl text-[#cdd8ea]">{st.detail}</p>
            </div>

            {paid && c?.enhanced && (
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`/cases/${c.publicId}/enhanced`} className="btn btn-primary">Open your Enhanced Report</Link>
                <a href={`/api/cases/${c.publicId}/summary`} className="btn btn-ghost" rel="nofollow">Download case summary</a>
              </div>
            )}
            {paid && c && !c.enhanced && <p className="mt-4 text-sm text-mute">Enhanced Report access for this case is no longer active. Contact support if you think this is a mistake.</p>}
            {pass && <Link className="btn btn-primary mt-4" href={HUB}>View predictions</Link>}
            {paid && !pass && !c && <p className="mt-4 text-sm text-mute">The case this order was bought for no longer exists, so there is no report to open.</p>}
            {invoice && (
              <div className="mt-5">
                <a href={invoice} className="btn btn-primary" rel="noopener nofollow">{o.status === "PARTIALLY_PAID" ? "Open invoice to complete the payment" : "Open invoice to pay"}</a>
                <p className="hint">Opens the hosted invoice at NOWPayments. Send the exact amount on the correct network.</p>
              </div>
            )}
            {(o.status === "EXPIRED" || o.status === "FAILED") && c && !c.enhanced && (
              <div className="mt-5"><Link href={`/checkout?case=${c.publicId}`} className="btn btn-ghost">Start a new checkout</Link></div>
            )}
            {st.pending && <div className="mt-5 border-t border-line pt-3"><OrderRefresh seconds={20} /></div>}
          </section>

          <section className="panel p-4 sm:p-5" aria-labelledby="rc-h">
            <h2 id="rc-h" className="text-xl font-bold">{paid ? "Receipt" : "Order details"}</h2>
            {!paid && <p className="mt-1 text-sm text-mute">This is not a receipt. A receipt exists only once the order is paid.</p>}
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-dim">Product</dt><dd className="text-silver">{PRODUCT_LABEL[o.product] ?? o.product}</dd></div>
              <div><dt className="text-dim">Price</dt><dd className="mono text-silver">${(o.priceUsdCents / 100).toFixed(2)} USD</dd></div>
              <div><dt className="text-dim">Created</dt><dd className="text-silver">{fmtDT(o.createdAt)}</dd></div>
              {o.confirmedAt && paid && <div><dt className="text-dim">Payment confirmed</dt><dd className="text-silver">{fmtDT(o.confirmedAt)}</dd></div>}
              <div><dt className="text-dim">Pay currency</dt><dd className="mono text-silver">{cur ?? "—"}</dd></div>
              {o.payAmount !== null && <div className="min-w-0"><dt className="text-dim">Invoiced amount</dt><dd className="mono break-all text-silver">{amount(o.payAmount)} {cur}</dd></div>}
              {o.actuallyPaid !== null && <div className="min-w-0"><dt className="text-dim">Amount received so far</dt><dd className="mono break-all text-silver">{amount(o.actuallyPaid)} {cur}</dd></div>}
              {o.txId && <div className="min-w-0 sm:col-span-2"><dt className="text-dim">Transaction ID</dt><dd className="mono break-all text-silver">{o.txId}</dd></div>}
              {c && <div><dt className="text-dim">Case</dt><dd><Link className="mono text-blue-2 underline underline-offset-2" href={`/cases/${c.publicId}`}>{c.publicId}</Link></dd></div>}
              <div><dt className="text-dim">Payment processor</dt><dd className="text-silver">NOWPayments (hosted invoice)</dd></div>
            </dl>
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Need help with this order?</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">Contact support and quote <span className="mono text-silver">{o.publicId}</span>. For a refund request choose the category “Refund”.</p>
            <Link href={supportHref} className="btn btn-ghost mt-3 w-full">Contact support</Link>
            <p className="mt-3 text-sm"><Link className="text-blue-2 underline underline-offset-2" href="/refund-policy">Payments & refunds policy</Link></p>
          </div>
          <Notice>Confirmation times depend on the network. If a payment you sent is not shown here after a few hours, contact support with the order ID and the transaction ID from your wallet.</Notice>
          {!pass && <Notice tone="warn">An Enhanced Report does not increase the chance of a ban. Valve alone decides the outcome of any report.</Notice>}
        </aside>
      </div>
    </div>
  );
}
