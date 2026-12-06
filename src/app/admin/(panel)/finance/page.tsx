import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { integrationStatus } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { providerStatus } from "@/lib/payments/nowpayments";
import { PRICE_MAX_CENTS, PRICE_MIN_CENTS, TIMEZONES, conversionFunnel, needsReconciliationWhere, reconciliationReasons, reportRange, revenueReport } from "@/lib/admin/finance";
import { ActionButton } from "@/components/admin/ActionButton";
import { BreakdownTable, FunnelTable, RevenueChart } from "@/components/admin/finance/Charts";
import { Card, Empty, F, Kpi, PageHead, fmtDT, usd } from "@/components/admin/ui";

export const metadata = { title: "Finance" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const safe = async <T,>(fn: () => Promise<T>): Promise<T | null> => { try { return await fn(); } catch { return null; } };

export default async function FinancePage({ searchParams }: { searchParams: SP }) {
  const { user } = await adminPage("finance.read");
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const range = reportRange({ from: s("from"), to: s("to"), days: Number(s("days")) || undefined, tz: s("tz") });
  const today = new Date().toISOString().slice(0, 10);

  const [rev, funnel, live, usage, premiumOn, priceCents, recon, reconCount, refundReq] = await Promise.all([
    safe(() => revenueReport(range)),
    safe(() => conversionFunnel(range)),
    providerStatus(),
    safe(async () => (await db.apiUsage.findUnique({ where: { day_provider: { day: today, provider: "nowpayments" } } })) ?? { calls: 0, errors: 0 }),
    safe(() => getSetting("flag.premium_checkout")),
    safe(() => getSetting("price.enhanced_report_cents")),
    safe(() => db.order.findMany({ where: needsReconciliationWhere(), orderBy: { updatedAt: "desc" }, take: 8 })),
    safe(() => db.order.count({ where: needsReconciliationWhere() })),
    safe(() => db.order.count({ where: { status: "REFUND_REQUESTED" } })),
  ]);
  const integ = integrationStatus();
  const owner = can(user.role, "settings.write");
  const ownerOnly = owner ? undefined : "Owner only (settings.write).";
  const orders = "/admin/finance/orders";
  const q = `from=${range.from}&to=${range.to}`;
  const isPreset = (d: number) => !s("from") && !s("to") && range.days === d;
  const tzNote = range.tz === "UTC" ? "" : " The linked order tables filter in UTC, so counts at the edges of the range can differ slightly.";

  return (
    <>
      <PageHead
        title="Finance"
        lead="Confirmed revenue and pending order value are always shown separately. Amounts are the USD list price of each order; crypto settlement amounts are on the individual orders."
        actions={<><Link href={orders} className="btn btn-ghost btn-sm">Orders</Link><Link href="/admin/finance/webhooks" className="btn btn-ghost btn-sm">Webhooks</Link></>}
      />

      <form method="get" action="/admin/finance" className="panel mb-4 flex flex-wrap items-end gap-3 p-3">
        <F label="From" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={range.from} /></F>
        <F label="To" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={range.to} /></F>
        <F label="Timezone for days" name="tz"><select id="f-tz" name="tz" className="select" defaultValue={range.tz}>{TIMEZONES.map((t) => <option key={t} value={t}>{t}</option>)}</select></F>
        <button className="btn btn-primary btn-sm">Apply</button>
        <Link href={`/admin/finance?days=30&tz=${range.tz}`} className="btn btn-ghost btn-sm" aria-current={isPreset(30) ? "true" : undefined}>Last 30 days</Link>
        <Link href={`/admin/finance?days=90&tz=${range.tz}`} className="btn btn-ghost btn-sm" aria-current={isPreset(90) ? "true" : undefined}>Last 90 days</Link>
      </form>
      <p className="mb-4 text-sm text-mute">Showing {range.from} to {range.to} ({range.days} day{range.days === 1 ? "" : "s"}, {range.tz}).{tzNote}</p>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Confirmed revenue" value={rev ? usd(rev.confirmed.cents) : null} href={`${orders}?status=CONFIRMED&by=confirmed&${q}`} sub={rev ? `${rev.confirmed.orders} confirmed order${rev.confirmed.orders === 1 ? "" : "s"}` : undefined} />
        <Kpi label="Pending (not revenue)" value={rev ? usd(rev.pending.cents) : null} href={`${orders}?pending=1&${q}`} sub={rev ? `${rev.pending.orders} awaiting payment` : undefined} />
        <Kpi label="Refund requested" value={refundReq} href={`${orders}?status=REFUND_REQUESTED`} sub="All time, open" />
        <Kpi label="Refunded" value={rev ? usd(rev.refunded.cents) : null} href={`${orders}?status=REFUNDED&${q}`} sub={rev ? `${rev.refunded.orders} order${rev.refunded.orders === 1 ? "" : "s"} created in range` : undefined} />
        <Kpi label="Needs reconciliation" value={reconCount} href={`${orders}?reconcile=1`} sub="All time" />
        <Kpi label="Checkout → confirmed" value={funnel ? (funnel.steps[1].count > 0 ? `${((funnel.steps[3].count / funnel.steps[1].count) * 100).toFixed(1)}%` : "n/a") : null} href={`${orders}?${q}`} sub={funnel ? `${funnel.steps[3].count} of ${funnel.steps[1].count} orders` : undefined} />
      </div>

      <Card title="Confirmed revenue vs pending value by day">
        {rev === null ? <p className="text-sm text-mute">Unavailable: the revenue report could not be computed. This is an error, not zero revenue.</p> : (
          <>
            <RevenueChart days={rev.byDay} tz={rev.tz} />
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-blue-2">Show daily figures as a table</summary>
              <div className="table-wrap mt-2 max-h-96 overflow-y-auto"><table className="table">
                <caption className="sr-only">Daily confirmed revenue and pending value</caption>
                <thead><tr><th scope="col">Day ({rev.tz})</th><th scope="col">Confirmed</th><th scope="col">Confirmed orders</th><th scope="col">Pending</th><th scope="col">Pending orders</th></tr></thead>
                <tbody>{[...rev.byDay].reverse().map((d) => <tr key={d.day}><td className="mono">{d.day}</td><td className="mono">{usd(d.confirmedCents)}</td><td className="mono">{d.confirmedOrders}</td><td className="mono text-mute">{usd(d.pendingCents)}</td><td className="mono text-mute">{d.pendingOrders}</td></tr>)}</tbody>
                <tfoot><tr><th scope="row">Total</th><td className="mono font-bold">{usd(rev.confirmed.cents)}</td><td className="mono">{rev.confirmed.orders}</td><td className="mono text-mute">{usd(rev.pending.cents)}</td><td className="mono text-mute">{rev.pending.orders}</td></tr></tfoot>
              </table></div>
            </details>
            <p className="hint">Confirmed = status CONFIRMED, dated by confirmation time. Pending = INVOICED, WAITING, CONFIRMING or PARTIALLY_PAID, dated by order creation; it may never be paid. Refund-requested and refunded orders are in neither.</p>
          </>
        )}
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Conversion funnel">
          {funnel === null ? <p className="text-sm text-mute">Unavailable: the funnel could not be computed.</p> : (
            <>
              <FunnelTable funnel={funnel} />
              <p className="hint">Records created in the selected range. “n/a” means the previous step had no records, so a rate cannot be calculated. Cases are counted per saved case; one user can prepare several.</p>
            </>
          )}
        </Card>
        <Card title="By product">
          {rev === null ? <p className="text-sm text-mute">Unavailable.</p> : rev.byProduct.length === 0 ? <Empty>No confirmed or pending orders in this period.</Empty> : <BreakdownTable title="Revenue by product" keyLabel="Product" rows={rev.byProduct} />}
        </Card>
        <Card title="By country (coarse)">
          {rev === null ? <p className="text-sm text-mute">Unavailable.</p> : rev.byCountry.length === 0 ? <Empty>No confirmed or pending orders in this period.</Empty> : <BreakdownTable title="Revenue by country" keyLabel="Country" rows={rev.byCountry} />}
          <p className="hint">Country is the coarse country code stored on the order at checkout. “Unknown” means none was recorded.</p>
        </Card>
        <Card title="By acquisition channel">
          {rev === null ? <p className="text-sm text-mute">Unavailable.</p> : rev.byChannel.length === 0 ? <Empty>No confirmed or pending orders in this period.</Empty> : <BreakdownTable title="Revenue by acquisition channel" keyLabel="Channel" rows={rev.byChannel} />}
          <p className="hint">The buyer’s first-touch channel copied to the order at checkout.</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Payment provider health (NOWPayments)">
          <dl className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Live status check (just now)</dt><dd>{live ? <span className="badge badge-ok">API reachable</span> : <span className="badge badge-danger">Not reachable / not OK</span>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">API key</dt><dd><span className={`badge ${integ.NOWPAYMENTS_API_KEY === "configured" ? "badge-ok" : "badge-danger"}`}>{integ.NOWPAYMENTS_API_KEY}</span></dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Webhook (IPN) secret</dt><dd><span className={`badge ${integ.NOWPAYMENTS_IPN_SECRET === "configured" ? "badge-ok" : "badge-danger"}`}>{integ.NOWPAYMENTS_IPN_SECRET}</span></dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">API calls today (UTC)</dt><dd className="mono">{usage === null ? <span className="text-mute">Unavailable</span> : usage.calls}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Failed calls today (UTC)</dt><dd className={`mono ${usage && usage.errors > 0 ? "text-danger" : ""}`}>{usage === null ? <span className="text-mute">Unavailable</span> : usage.errors}</dd></div>
          </dl>
          <p className="hint">{usage === null ? "The usage counter could not be read." : "Counters include this page’s own status check, which may not be counted yet."} Secret values are never displayed; only whether they are set.</p>
        </Card>

        <Card title="Premium checkout" actions={can(user.role, "settings.read") ? <Link className="btn btn-ghost btn-sm" href="/admin/settings">All settings</Link> : undefined}>
          <dl className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Checkout (flag.premium_checkout)</dt><dd>{premiumOn === null ? <span className="text-mute">Unavailable</span> : premiumOn ? <span className="badge badge-ok">On: live payments accepted</span> : <span className="badge badge-warn">Off</span>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Enhanced Report price for new orders</dt><dd className="mono">{priceCents === null ? <span className="text-mute">Unavailable</span> : usd(priceCents)}</dd></div>
          </dl>
          <p className="mt-3 rounded-lg border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]"><strong>Before enabling live payments:</strong> owner approval, a verified provider webhook (a signed test event visible under Webhooks) and a completed legal review are required. Switching this on starts taking real money.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {premiumOn
              ? <ActionButton label="Turn checkout off" tone="danger" url="/api/admin/finance/settings" payload={{ action: "premium", enabled: false }} reason confirm="Stop accepting new orders? Invoices already issued can still be paid and will be fulfilled." disabled={!owner || premiumOn === null} disabledReason={ownerOnly} />
              : <ActionButton label="Turn checkout on" tone="primary" url="/api/admin/finance/settings" payload={{ action: "premium", enabled: true }} reason confirm="Enable live payments? Confirm that owner approval, a verified webhook and the legal review are all in place. State that in the reason." disabled={!owner || premiumOn === null || integ.NOWPAYMENTS_API_KEY !== "configured" || integ.NOWPAYMENTS_IPN_SECRET !== "configured"} disabledReason={ownerOnly ?? (premiumOn === null ? "Current state unavailable." : "The provider API key and webhook secret must be configured first.")} />}
            <ActionButton label="Change price" url="/api/admin/finance/settings" payload={{ action: "price" }} reason fields={[{ name: "cents", label: `New price in US cents (${PRICE_MIN_CENTS}–${PRICE_MAX_CENTS})`, type: "number", required: true, placeholder: priceCents === null ? undefined : String(priceCents) }]} confirm="Applies to orders created from now on. Existing orders and invoices keep their price." disabled={!owner} disabledReason={ownerOnly} />
          </div>
          <h3 className="mb-1 mt-5 text-sm font-semibold text-silver">Promo codes</h3>
          <div className="flex flex-wrap items-start gap-3"><ActionButton label="Create promo code" url="/api/admin/finance/settings" disabled disabledReason="Not implemented: there is no promo-code model or checkout support yet, so no codes exist and none can be created." /></div>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Orders needing reconciliation" actions={<Link className="btn btn-ghost btn-sm" href={`${orders}?reconcile=1`}>View all{reconCount !== null ? ` (${reconCount})` : ""}</Link>}>
          {recon === null ? <p className="text-sm text-mute">Unavailable: the reconciliation queue could not be read.</p> : recon.length === 0 ? <Empty>No orders need reconciliation.</Empty> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">USD</th><th scope="col">Why</th><th scope="col">Updated</th></tr></thead>
              <tbody>{recon.map((o) => <tr key={o.id}><td><Link className="mono font-semibold text-blue-2 hover:underline" href={`${orders}/${o.id}`}>{o.publicId}</Link></td><td><span className="badge">{o.status.replace("_", " ")}</span></td><td className="mono">{usd(o.priceUsdCents)}</td><td className="min-w-[220px]">{reconciliationReasons(o).join(" · ") || "—"}</td><td className="whitespace-nowrap text-mute">{fmtDT(o.updatedAt)}</td></tr>)}</tbody>
            </table></div>
          )}
        </Card>
      </div>
    </>
  );
}
