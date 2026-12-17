import { Prisma, type Order, type OrderStatus, type PaymentEvent } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../session";
import { requireReason } from "../admin";
import { publicId } from "../crypto";
import { toCsv } from "../http";
import { getSetting, setSetting } from "../settings";
import { getPayment, type ProviderPayment } from "../payments/nowpayments";
import { fulfil, grantEntitlement, revokeEntitlement } from "../payments/orders";
import type { Actor } from "./safety";

/**
 * Business rules for Finance & Commerce. Callable without HTTP; every provider call is injectable.
 * Core invariant: staff can never set a payment status by hand. A status only moves when
 * (a) the provider's own API confirms it, or (b) it is the internal REFUND_REQUESTED workflow marker.
 */
export type GetPayment = (paymentId: string) => Promise<ProviderPayment | null>;

export const ORDER_STATUSES: OrderStatus[] = ["CREATED", "INVOICED", "WAITING", "CONFIRMING", "PARTIALLY_PAID", "CONFIRMED", "EXPIRED", "FAILED", "REFUND_REQUESTED", "REFUNDED"];
export const PENDING_STATUSES: OrderStatus[] = ["INVOICED", "WAITING", "CONFIRMING", "PARTIALLY_PAID"];
const PRE_CONFIRM: OrderStatus[] = ["CREATED", "INVOICED", "WAITING", "CONFIRMING", "PARTIALLY_PAID", "EXPIRED", "FAILED"];

export const PRICE_MIN_CENTS = 100;
export const PRICE_MAX_CENTS = 5000;

/** Orders a human should look at: provider notes, under/over-payment, money received on a dead invoice. */
export function needsReconciliationWhere(): Prisma.OrderWhereInput {
  return {
    OR: [
      { reconcileNote: { not: null } },
      { status: "PARTIALLY_PAID" },
      { status: { in: ["EXPIRED", "FAILED"] }, actuallyPaid: { gt: 0 } },
      { status: "CONFIRMED", payAmount: { not: null }, actuallyPaid: { lt: db.order.fields.payAmount } },
    ],
  };
}

export function reconciliationReasons(o: Pick<Order, "status" | "reconcileNote" | "actuallyPaid" | "payAmount">): string[] {
  const out: string[] = [];
  const paid = o.actuallyPaid ? Number(o.actuallyPaid) : 0;
  if (o.status === "PARTIALLY_PAID") out.push("Underpaid (partially paid)");
  if ((o.status === "EXPIRED" || o.status === "FAILED") && paid > 0) out.push(`Funds received on an ${o.status.toLowerCase()} invoice`);
  if (o.status === "CONFIRMED" && o.payAmount && o.actuallyPaid && paid < Number(o.payAmount)) out.push("Confirmed with less paid than invoiced");
  if (o.reconcileNote) out.push("Has a reconciliation note");
  return out;
}

export const dec = (d: Prisma.Decimal | null | undefined): string | null => (d === null || d === undefined ? null : d.toString());

// ——— Reporting ———
export const TIMEZONES = ["UTC", "Europe/London", "Europe/Berlin", "Europe/Helsinki", "Europe/Istanbul", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "America/Sao_Paulo", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"] as const;

export function safeTz(tz: string | undefined | null): string {
  return (TIMEZONES as readonly string[]).includes(tz ?? "") ? (tz as string) : "UTC";
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Calendar day (YYYY-MM-DD) of an instant in a timezone. */
export function dayIn(tz: string, at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Normalises the report range: explicit from/to days win, else the last `days` (30 or 90) ending today in `tz`. Max 366 days. */
export function reportRange(p: { from?: string; to?: string; days?: number; tz?: string }, now = new Date()): { from: string; to: string; tz: string; days: number } {
  const tz = safeTz(p.tz);
  const today = dayIn(tz, now);
  let to = p.to && DAY.test(p.to) && !Number.isNaN(Date.parse(p.to)) ? p.to : today;
  const span = p.days === 90 ? 90 : 30;
  let from = p.from && DAY.test(p.from) && !Number.isNaN(Date.parse(p.from)) ? p.from : addDays(to, -(span - 1));
  if (from > to) [from, to] = [to, from];
  if (addDays(from, 365) < to) from = addDays(to, -365);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400_000) + 1;
  return { from, to, tz, days };
}

export type RevenueDay = { day: string; confirmedCents: number; confirmedOrders: number; pendingCents: number; pendingOrders: number };
export type Breakdown = { key: string; confirmedCents: number; confirmedOrders: number; pendingCents: number; pendingOrders: number };
export type RevenueReport = {
  from: string; to: string; tz: string;
  confirmed: { cents: number; orders: number };
  pending: { cents: number; orders: number };
  refundRequested: { cents: number; orders: number };
  refunded: { cents: number; orders: number };
  byDay: RevenueDay[];
  byProduct: Breakdown[];
  byCountry: Breakdown[];
  byChannel: Breakdown[];
};

type AggRow = { day: string; product: string; country: string | null; channel: string | null; kind: string; cents: number; orders: number };

/**
 * Confirmed revenue (status CONFIRMED, dated by confirmation) and pending value (awaiting payment,
 * dated by creation) are aggregated separately and are never added together. Amounts are the USD list
 * price of each order, not the crypto settlement value. Refund-requested and refunded orders are reported apart.
 */
export async function revenueReport(range: { from: string; to: string; tz: string }): Promise<RevenueReport> {
  const tz = safeTz(range.tz);
  const local = (col: Prisma.Sql) => Prisma.sql`((${col} AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date`;
  const within = (col: Prisma.Sql) => Prisma.sql`${local(col)} BETWEEN ${range.from}::date AND ${range.to}::date`;
  const rows = await db.$queryRaw<AggRow[]>(Prisma.sql`
    SELECT to_char(d, 'YYYY-MM-DD') AS day, product, country, channel, kind, sum(cents)::int AS cents, count(*)::int AS orders FROM (
      SELECT ${local(Prisma.sql`o."confirmedAt"`)} AS d, o."product" AS product, o."country" AS country, o."channel" AS channel, 'confirmed' AS kind, o."priceUsdCents" AS cents
        FROM "Order" o WHERE o."status" = 'CONFIRMED' AND o."confirmedAt" IS NOT NULL AND ${within(Prisma.sql`o."confirmedAt"`)}
      UNION ALL
      SELECT ${local(Prisma.sql`o."createdAt"`)}, o."product", o."country", o."channel", 'pending', o."priceUsdCents"
        FROM "Order" o WHERE o."status" IN ('INVOICED','WAITING','CONFIRMING','PARTIALLY_PAID') AND ${within(Prisma.sql`o."createdAt"`)}
      UNION ALL
      SELECT ${local(Prisma.sql`o."createdAt"`)}, o."product", o."country", o."channel", lower(o."status"::text), o."priceUsdCents"
        FROM "Order" o WHERE o."status" IN ('REFUND_REQUESTED','REFUNDED') AND ${within(Prisma.sql`o."createdAt"`)}
    ) x GROUP BY 1, 2, 3, 4, 5`);

  const tot = (kind: string) => rows.filter((r) => r.kind === kind).reduce((a, r) => ({ cents: a.cents + r.cents, orders: a.orders + r.orders }), { cents: 0, orders: 0 });
  const byDayMap = new Map<string, RevenueDay>();
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) byDayMap.set(d, { day: d, confirmedCents: 0, confirmedOrders: 0, pendingCents: 0, pendingOrders: 0 });
  const group = (keyOf: (r: AggRow) => string) => {
    const m = new Map<string, Breakdown>();
    for (const r of rows) {
      if (r.kind !== "confirmed" && r.kind !== "pending") continue;
      const k = keyOf(r);
      const b = m.get(k) ?? { key: k, confirmedCents: 0, confirmedOrders: 0, pendingCents: 0, pendingOrders: 0 };
      if (r.kind === "confirmed") { b.confirmedCents += r.cents; b.confirmedOrders += r.orders; } else { b.pendingCents += r.cents; b.pendingOrders += r.orders; }
      m.set(k, b);
    }
    return [...m.values()].sort((a, b) => b.confirmedCents - a.confirmedCents || b.pendingCents - a.pendingCents || a.key.localeCompare(b.key));
  };
  for (const r of rows) {
    const d = byDayMap.get(r.day);
    if (!d) continue;
    if (r.kind === "confirmed") { d.confirmedCents += r.cents; d.confirmedOrders += r.orders; }
    if (r.kind === "pending") { d.pendingCents += r.cents; d.pendingOrders += r.orders; }
  }
  return {
    from: range.from, to: range.to, tz,
    confirmed: tot("confirmed"), pending: tot("pending"), refundRequested: tot("refund_requested"), refunded: tot("refunded"),
    byDay: [...byDayMap.values()],
    byProduct: group((r) => r.product),
    byCountry: group((r) => (r.country ?? "").toUpperCase() || "Unknown"),
    byChannel: group((r) => r.channel || "Unknown"),
  };
}

export type Funnel = { steps: { key: string; label: string; count: number; rate: number | null }[] };

/** Case prepared → checkout started → invoiced → confirmed, for records created in the range. A rate is null when its base is zero. */
export async function conversionFunnel(range: { from: string; to: string; tz: string }): Promise<Funnel> {
  const tz = safeTz(range.tz);
  const within = (col: Prisma.Sql) => Prisma.sql`((${col} AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date BETWEEN ${range.from}::date AND ${range.to}::date`;
  const [c, o] = await Promise.all([
    db.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT count(*)::int AS n FROM "Case" c WHERE ${within(Prisma.sql`c."createdAt"`)}`),
    db.$queryRaw<{ started: number; invoiced: number; confirmed: number }[]>(Prisma.sql`
      SELECT count(*)::int AS started,
             count(*) FILTER (WHERE o."providerInvoiceId" IS NOT NULL)::int AS invoiced,
             count(*) FILTER (WHERE o."confirmedAt" IS NOT NULL)::int AS confirmed
      FROM "Order" o WHERE ${within(Prisma.sql`o."createdAt"`)}`),
  ]);
  const counts = [c[0]?.n ?? 0, o[0]?.started ?? 0, o[0]?.invoiced ?? 0, o[0]?.confirmed ?? 0];
  const labels: [string, string][] = [["prepared", "Case prepared"], ["checkout", "Checkout started (order created)"], ["invoiced", "Invoice issued by provider"], ["confirmed", "Payment confirmed"]];
  return { steps: labels.map(([key, label], i) => ({ key, label, count: counts[i], rate: i === 0 ? null : counts[i - 1] > 0 ? counts[i] / counts[i - 1] : null })) };
}

// ——— Orders ———
export type OrderFilters = { status?: OrderStatus; from?: Date; to?: Date; dateField?: "createdAt" | "confirmedAt"; currency?: string; userId?: string; reconcile?: boolean; q?: string; pending?: boolean };

export function orderWhere(f: OrderFilters): Prisma.OrderWhereInput {
  const and: Prisma.OrderWhereInput[] = [];
  if (f.status) and.push({ status: f.status });
  if (f.pending) and.push({ status: { in: PENDING_STATUSES } });
  if (f.from || f.to) and.push({ [f.dateField === "confirmedAt" ? "confirmedAt" : "createdAt"]: { gte: f.from, lte: f.to } });
  if (f.currency) and.push({ payCurrency: { equals: f.currency, mode: "insensitive" } });
  if (f.userId) and.push({ userId: f.userId });
  if (f.q) and.push({ OR: [{ publicId: { equals: f.q.toUpperCase() } }, { providerPaymentId: f.q }, { providerInvoiceId: f.q }, { txId: f.q }] });
  if (f.reconcile) and.push(needsReconciliationWhere());
  return and.length ? { AND: and } : {};
}

async function loadOrder(id: string): Promise<Order> {
  const o = await db.order.findUnique({ where: { id } });
  if (!o) throw new HttpError(404, "Order not found.", "not_found");
  return o;
}

export const CSV_COLUMNS = ["order_id", "date", "user_id", "product", "usd_price", "status", "pay_currency", "pay_amount", "actually_paid", "fee", "outcome", "tx_id", "confirmed_at"];
export const CSV_MAX_ROWS = 50_000;

export function orderCsvRow(o: Order): Record<string, unknown> {
  return {
    order_id: o.publicId,
    date: o.createdAt.toISOString(),
    user_id: o.userId,
    product: o.product,
    usd_price: (o.priceUsdCents / 100).toFixed(2),
    status: o.status,
    pay_currency: o.payCurrency,
    pay_amount: dec(o.payAmount),
    actually_paid: dec(o.actuallyPaid),
    fee: o.feeAmount ? `${dec(o.feeAmount)}${o.feeCurrency ? " " + o.feeCurrency : ""}` : null,
    outcome: o.outcomeAmount ? `${dec(o.outcomeAmount)}${o.outcomeCurrency ? " " + o.outcomeCurrency : ""}` : null,
    tx_id: o.txId,
    confirmed_at: o.confirmedAt?.toISOString() ?? null,
  };
}

/** Accounting export. Internal ids only: no names, emails, SteamIDs or invoice URLs. Cells are formula-injection safe via toCsv(). */
export async function ordersCsv(f: { from?: Date; to?: Date; status?: OrderStatus }, actor?: Actor): Promise<{ csv: string; rows: number; truncated: boolean }> {
  const orders = await db.order.findMany({ where: orderWhere(f), orderBy: { createdAt: "asc" }, take: CSV_MAX_ROWS + 1 });
  const truncated = orders.length > CSV_MAX_ROWS;
  const rows = orders.slice(0, CSV_MAX_ROWS).map(orderCsvRow);
  if (actor) await actor.log({ action: "finance.export", subjectType: "Order", after: { rows: rows.length, from: f.from ?? null, to: f.to ?? null, status: f.status ?? null, truncated } });
  return { csv: toCsv(rows, CSV_COLUMNS), rows: rows.length, truncated };
}

// ——— Reconciliation against the provider ———
export type ProviderView = { paymentId: string; status: string; payCurrency: string | null; payAmount: number | null; actuallyPaid: number | null; priceAmount: number | null; priceCurrency: string | null; outcomeAmount: number | null; outcomeCurrency: string | null; updatedAt: string | null };
export type ReconcileOutcome = "no_payment_id" | "provider_unavailable" | "fulfilled" | "already_confirmed" | "mismatch" | "not_applicable" | "no_change";
export type ReconcileResult = { outcome: ReconcileOutcome; message: string; provider: ProviderView | null; checks?: Record<string, boolean> };

function providerView(id: string, p: ProviderPayment): ProviderView {
  const n = (v: unknown) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
  return { paymentId: id, status: String(p.payment_status ?? "unknown"), payCurrency: p.pay_currency ?? null, payAmount: n(p.pay_amount), actuallyPaid: n(p.actually_paid), priceAmount: n(p.price_amount), priceCurrency: p.price_currency ?? null, outcomeAmount: n(p.outcome_amount), outcomeCurrency: p.outcome_currency ?? null, updatedAt: p.updated_at ? String(p.updated_at) : null };
}

/** The same matching rules the webhook applies, evaluated against the provider's live answer. */
export function matchChecks(order: Order, live: ProviderPayment): Record<string, boolean> {
  const pay = Number(live.pay_amount ?? 0);
  const paid = Number(live.actually_paid ?? 0);
  return {
    order_id: String(live.order_id ?? "") === order.publicId,
    price: Number(live.price_amount) === order.priceUsdCents / 100 && String(live.price_currency ?? "usd").toLowerCase() === "usd",
    currency: !order.payCurrency || !live.pay_currency || String(live.pay_currency).toLowerCase() === order.payCurrency.toLowerCase(),
    paid_in_full: pay > 0 && paid >= pay,
  };
}

/**
 * "Re-check with provider": asks NOWPayments for the payment's current state. The only state change it can
 * make is fulfilment, and only when the provider itself reports `finished` and order id, price, currency and
 * paid amount all match. Idempotent: fulfil() is unique per order, and a confirmed order is left untouched.
 */
export async function reconcileOrder(orderId: string, actor: Actor, get: GetPayment = getPayment, opts: { paymentId?: string; via?: string } = {}): Promise<ReconcileResult> {
  const order = await loadOrder(orderId);
  const pid = order.providerPaymentId ?? opts.paymentId ?? null;
  const finish = async (r: ReconcileResult): Promise<ReconcileResult> => {
    await actor.log({ action: "order.recheck", subjectType: "Order", subjectId: order.id, before: { status: order.status }, after: { outcome: r.outcome, providerStatus: r.provider?.status ?? null, checks: r.checks ?? null, via: opts.via ?? "manual" } });
    return r;
  };
  if (!pid) return finish({ outcome: "no_payment_id", provider: null, message: "The provider has not assigned a payment id to this order yet (the customer has not chosen to pay the invoice, or no webhook has arrived). There is nothing to check." });
  const live = await get(pid);
  if (!live) return finish({ outcome: "provider_unavailable", provider: null, message: "The provider did not return this payment (unreachable, not configured, or unknown id). Nothing was changed. Try again later." });
  const provider = providerView(pid, live);
  const checks = matchChecks(order, live);
  const allOk = Object.values(checks).every(Boolean);

  if (live.payment_status === "finished") {
    if (order.status === "CONFIRMED") return finish({ outcome: "already_confirmed", provider, checks, message: "The provider reports finished and the order is already confirmed. Nothing to do." });
    if (!PRE_CONFIRM.includes(order.status)) return finish({ outcome: "not_applicable", provider, checks, message: `The provider reports finished, but the order is in the refund workflow (${order.status}). It was not changed.` });
    if (!allOk) {
      const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k).join(", ");
      const note = `Provider re-check: finished but mismatch on ${failed}. Not fulfilled; needs manual review.`;
      await db.order.update({ where: { id: order.id }, data: { reconcileNote: appendNote(order.reconcileNote, note) } });
      return finish({ outcome: "mismatch", provider, checks, message: `The provider reports finished, but these checks failed: ${failed}. The order was NOT fulfilled and has been flagged for reconciliation.` });
    }
    await fulfil(order.id, {
      providerPaymentId: pid,
      payAmount: live.pay_amount ?? undefined,
      actuallyPaid: live.actually_paid ?? undefined,
      outcomeAmount: live.outcome_amount ?? undefined,
      outcomeCurrency: live.outcome_currency ?? undefined,
      txId: live.payin_hash ?? undefined,
      feeAmount: live.fee ? (live.fee.depositFee ?? 0) + (live.fee.withdrawalFee ?? 0) + (live.fee.serviceFee ?? 0) : undefined,
      feeCurrency: live.fee?.currency ?? undefined,
    });
    await actor.log({ action: "order.reconcile_fulfil", subjectType: "Order", subjectId: order.id, before: { status: order.status }, after: { status: "CONFIRMED", providerPaymentId: pid }, reason: "provider reports finished; order id, price, currency and amount match" });
    return finish({ outcome: "fulfilled", provider, checks, message: "The provider confirms the payment is finished and everything matches. The order is now confirmed and the entitlement was granted." });
  }
  if (live.payment_status === "refunded" && order.status !== "REFUNDED") return finish({ outcome: "no_change", provider, checks, message: "The provider reports this payment as refunded. Use “Record refund completed at provider” to record it and revoke the entitlement." });
  return finish({ outcome: "no_change", provider, checks, message: `The provider currently reports “${provider.status}”. Nothing was changed; the order follows provider webhooks and is only fulfilled once the provider reports finished.` });
}

function appendNote(prev: string | null, note: string, now = new Date()): string {
  const line = `[${now.toISOString().slice(0, 16).replace("T", " ")} UTC] ${note}`;
  return (prev ? `${prev}\n${line}` : line).slice(-4000);
}

export async function addReconcileNote(orderId: string, actor: Actor, note: string | undefined | null): Promise<Order> {
  const text = (note ?? "").trim();
  if (text.length < 5) throw new HttpError(400, "Write a note of at least 5 characters.", "validation");
  const order = await loadOrder(orderId);
  const u = await db.order.update({ where: { id: order.id }, data: { reconcileNote: appendNote(order.reconcileNote, `Staff note: ${text.slice(0, 1000)}`) } });
  await actor.log({ action: "order.reconcile_note", subjectType: "Order", subjectId: order.id, before: { reconcileNote: order.reconcileNote }, after: { reconcileNote: u.reconcileNote }, reason: text.slice(0, 500) });
  return u;
}

/** Marks the reconciliation as done by clearing the note (its full text is preserved in the audit log). Does not touch the status. */
export async function clearReconcileNote(orderId: string, actor: Actor, reason: string | undefined | null): Promise<Order> {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  if (!order.reconcileNote) throw new HttpError(409, "This order has no reconciliation note to clear.", "conflict");
  const u = await db.order.update({ where: { id: order.id }, data: { reconcileNote: null } });
  await actor.log({ action: "order.reconcile_cleared", subjectType: "Order", subjectId: order.id, before: { reconcileNote: order.reconcileNote }, after: { reconcileNote: null }, reason: why });
  return u;
}

// ——— Refund workflow ———
export function refundRequestAllowed(o: Pick<Order, "status" | "actuallyPaid">): boolean {
  if (o.status === "CONFIRMED" || o.status === "PARTIALLY_PAID") return true;
  return (o.status === "EXPIRED" || o.status === "FAILED") && !!o.actuallyPaid && Number(o.actuallyPaid) > 0;
}

/** Internal workflow marker only: no money moves. Opens (or appends to) a refund support ticket for the customer. */
export async function requestRefund(orderId: string, actor: Actor, reason: string | undefined | null): Promise<{ order: Order; ticketRef: string }> {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  if (order.status === "REFUND_REQUESTED") throw new HttpError(409, "A refund is already marked as requested for this order.", "conflict");
  if (!refundRequestAllowed(order)) throw new HttpError(409, `A refund can only be requested for an order on which funds were received. This order is ${order.status} with nothing recorded as paid.`, "conflict");
  const result = await db.$transaction(async (tx) => {
    const subject = `Refund request for order ${order.publicId}`;
    const body = `Staff marked a refund as requested for order ${order.publicId}. Refunds are issued by the payment provider; this ticket is updated once the provider confirms.`;
    const existing = await tx.ticket.findFirst({ where: { userId: order.userId, category: "refund", subject, status: { not: "CLOSED" } } });
    const ticket = existing
      ? await tx.ticket.update({ where: { id: existing.id }, data: { messages: { create: { authorId: actor.id, fromStaff: true, body } } } })
      : await tx.ticket.create({ data: { publicId: publicId("T", 8), userId: order.userId, category: "refund", subject, messages: { create: { authorId: actor.id, fromStaff: true, body } } } });
    const u = await tx.order.update({ where: { id: order.id }, data: { status: "REFUND_REQUESTED" } });
    return { order: u, ticketRef: ticket.publicId };
  });
  await actor.log({ action: "order.refund_requested", subjectType: "Order", subjectId: order.id, before: { status: order.status }, after: { status: "REFUND_REQUESTED", ticket: result.ticketRef }, reason: why });
  return result;
}

/** Undo for a mistaken request: restores the exact status recorded in the audit entry of the request. Never an arbitrary status. */
export async function cancelRefundRequest(orderId: string, actor: Actor, reason: string | undefined | null): Promise<Order> {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  if (order.status !== "REFUND_REQUESTED") throw new HttpError(409, "This order has no open refund request.", "conflict");
  const last = await db.auditLog.findFirst({ where: { action: "order.refund_requested", subjectType: "Order", subjectId: order.id }, orderBy: { createdAt: "desc" } });
  const prev = (last?.before as { status?: string } | null)?.status as OrderStatus | undefined;
  if (!prev || !ORDER_STATUSES.includes(prev) || prev === "REFUND_REQUESTED" || prev === "REFUNDED") throw new HttpError(409, "The status before the refund request is not on record, so it cannot be restored automatically.", "conflict");
  const u = await db.order.update({ where: { id: order.id }, data: { status: prev } });
  await actor.log({ action: "order.refund_request_cancelled", subjectType: "Order", subjectId: order.id, before: { status: "REFUND_REQUESTED" }, after: { status: prev }, reason: why });
  return u;
}

export const REFUND_REFUSAL = "Refunds are executed in the NOWPayments dashboard, not here. A refund can be recorded only after the provider itself reports the payment as “refunded”.";

/**
 * Records a refund ONLY when the provider's API reports `refunded` for this order's payment.
 * Anything else is refused: this function can never fabricate a refund.
 */
export async function recordRefundCompleted(orderId: string, actor: Actor, reason: string | undefined | null, get: GetPayment = getPayment): Promise<Order> {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  if (order.status === "REFUNDED") throw new HttpError(409, "This order is already recorded as refunded.", "conflict");
  if (!order.providerPaymentId) throw new HttpError(409, `This order has no provider payment id, so a refund cannot be verified. ${REFUND_REFUSAL}`, "refund_unverified");
  const live = await get(order.providerPaymentId);
  if (!live) throw new HttpError(502, `The provider could not be reached to verify the refund. Nothing was changed. ${REFUND_REFUSAL}`, "provider_unavailable");
  if (String(live.order_id ?? "") !== order.publicId) throw new HttpError(409, `The provider's payment does not belong to this order. Nothing was changed. ${REFUND_REFUSAL}`, "refund_unverified");
  if (live.payment_status !== "refunded") throw new HttpError(409, `The provider reports this payment as “${live.payment_status}”, not “refunded”. Nothing was changed. ${REFUND_REFUSAL}`, "refund_unverified");
  const u = await db.$transaction(async (tx) => {
    const o = await tx.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
    await tx.entitlement.updateMany({ where: { orderId: order.id, revokedAt: null }, data: { revokedAt: new Date(), revokedById: actor.id, revokeReason: "Refund confirmed by provider" } });
    if (order.caseId) await tx.case.updateMany({ where: { id: order.caseId }, data: { enhanced: false } });
    return o;
  });
  await actor.log({ action: "order.refund_recorded", subjectType: "Order", subjectId: order.id, before: { status: order.status }, after: { status: "REFUNDED", providerStatus: "refunded", entitlementRevoked: true }, reason: why });
  return u;
}

// ——— Entitlements for an order's user ———
export async function grantOrderEntitlement(orderId: string, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  if(order.product.startsWith("guessfc_")) throw new HttpError(409,"Grant predictions from the user's subscriptions panel.","conflict");
  const user = await db.user.findUnique({ where: { id: order.userId }, select: { state: true } });
  if (!user || user.state === "DELETED") throw new HttpError(409, "The order's user account no longer exists.", "conflict");
  const caseExists = order.caseId ? (await db.case.count({ where: { id: order.caseId, reporterId: order.userId } })) > 0 : false;
  return grantEntitlement({ userId: order.userId, caseId: caseExists ? order.caseId : null, grantedById: actor.id, grantedByRole: actor.role, reason: `${why} (order ${order.publicId})` });
}

export async function revokeOrderEntitlement(orderId: string, entitlementId: string, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  const order = await loadOrder(orderId);
  const e = await db.entitlement.findUnique({ where: { id: entitlementId } });
  // Object-level check: the entitlement must belong to this order's user.
  if (!e || e.userId !== order.userId) throw new HttpError(404, "Entitlement not found for this order's user.", "not_found");
  if (e.revokedAt) throw new HttpError(409, "This entitlement is already revoked.", "conflict");
  return revokeEntitlement({ entitlementId: e.id, revokedById: actor.id, revokedByRole: actor.role, reason: `${why} (order ${order.publicId})` });
}

// ——— Webhook history ———
export const EVENT_RESULTS = ["received", "fulfilled", "refunded", "duplicate_ignored", "unknown_order", "ignored_unknown_status", "ignored_stale_transition", "ignored_other_payment_after_confirmation", "mismatch_needs_reconciliation", "awaiting_provider_confirmation", "rejected_bad_signature", "status_waiting", "status_confirming", "status_partially_paid", "status_expired", "status_failed"];

export function eventWhere(f: { result?: string; valid?: boolean; from?: Date; to?: Date; orderId?: string }): Prisma.PaymentEventWhereInput {
  return {
    ...(f.result ? { result: f.result } : {}),
    ...(f.valid !== undefined ? { signatureValid: f.valid } : {}),
    ...(f.orderId ? { orderId: f.orderId } : {}),
    ...(f.from || f.to ? { receivedAt: { gte: f.from, lte: f.to } } : {}),
  };
}

/** Defence in depth for display: payloads are stored redacted, and anything that looks like a credential is masked again. */
export function displayPayload(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined || depth > 4) return v ?? null;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => displayPayload(x, depth + 1));
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = /secret|sig|token|key|password|address|ip$|^ip|email/i.test(k) && x ? "[redacted]" : displayPayload(x, depth + 1);
    return out;
  }
  return v;
}

export function retryEligibility(e: Pick<PaymentEvent, "signatureValid" | "orderId">, order: Pick<Order, "status"> | null): { ok: boolean; reason?: string } {
  if (!e.signatureValid) return { ok: false, reason: "Signature was invalid: never replayed" };
  if (!e.orderId || !order) return { ok: false, reason: "No matching order" };
  if (order.status === "CONFIRMED") return { ok: false, reason: "Order already confirmed" };
  if (order.status === "REFUND_REQUESTED" || order.status === "REFUNDED") return { ok: false, reason: "Order is in the refund workflow" };
  return { ok: true };
}

/**
 * Replay-safe retry: the stored payload is NOT re-applied. We only use it to find the payment id and then
 * run the same provider re-check as the order page, so the outcome depends solely on the provider's live state.
 */
export async function retryPaymentEvent(eventId: string, actor: Actor, get: GetPayment = getPayment): Promise<ReconcileResult> {
  const e = await db.paymentEvent.findUnique({ where: { id: eventId }, include: { order: true } });
  if (!e) throw new HttpError(404, "Webhook event not found.", "not_found");
  const el = retryEligibility(e, e.order);
  if (!el.ok || !e.order) throw new HttpError(409, `This event cannot be retried: ${el.reason}.`, "conflict");
  const pid = (e.payloadRedacted as { payment_id?: unknown } | null)?.payment_id;
  return reconcileOrder(e.order.id, actor, get, { paymentId: pid === null || pid === undefined ? undefined : String(pid), via: `webhook:${e.id}` });
}

// ——— Premium controls (owner only; the route enforces settings.write) ———
export async function setPremiumCheckout(enabled: boolean, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  const before = await getSetting("flag.premium_checkout");
  if (before === enabled) throw new HttpError(409, `Premium checkout is already ${enabled ? "on" : "off"}.`, "conflict");
  await setSetting("flag.premium_checkout", enabled, actor.id);
  await actor.log({ action: "settings.update", subjectType: "Setting", subjectId: "flag.premium_checkout", before: { value: before }, after: { value: enabled }, reason: why });
}

/** Applies to orders created from now on; existing orders keep the price they were created with. */
export async function setEnhancedPrice(cents: number, actor: Actor, reason: string | undefined | null) {
  const why = requireReason(reason);
  if (!Number.isInteger(cents) || cents < PRICE_MIN_CENTS || cents > PRICE_MAX_CENTS) throw new HttpError(400, `The price must be a whole number of cents between ${PRICE_MIN_CENTS} and ${PRICE_MAX_CENTS}.`, "validation");
  const before = await getSetting("price.enhanced_report_cents");
  if (before === cents) throw new HttpError(409, "That is already the current price.", "conflict");
  await setSetting("price.enhanced_report_cents", cents, actor.id);
  await actor.log({ action: "settings.update", subjectType: "Setting", subjectId: "price.enhanced_report_cents", before: { value: before }, after: { value: cents }, reason: why });
}
