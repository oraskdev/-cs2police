import { fetchBans } from "../steam/api";
import { banFingerprint } from "../watchlist";
import { PASS, ULTIMATE, isPass, passPrice, type Pass, passPeriod } from "../predictions/plan";
import { lockAccount, nextStart } from "../predictions/access";
import { canSell, schedule } from "../predictions/guessfc";
import type { Order, OrderStatus, User, Prisma } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { publicId, sha256 } from "../crypto";
import { flag, getSetting } from "../settings";
import { HttpError } from "../session";
import { audit, redact } from "../audit";
import { rateLimit } from "../ratelimit";
import { createInvoice, getPayment, minAmount, verifyIpn, type ProviderPayment } from "./nowpayments";

export const PRODUCT = "enhanced_report";

let minCache: { at: number; list: { currency: string; minUsd: number; ok: boolean }[] } | null = null;

/**
 * Currencies offered at checkout = configured list ∩ those whose current provider minimum is
 * safely below the server-side price. Options that cannot process the price are disabled, never re-priced.
 */
export async function checkoutOptions(product: typeof PRODUCT | Pass = PRODUCT): Promise<{ enabled: boolean; reason?: string; priceCents: number; currencies: { currency: string; minUsd: number; ok: boolean }[] }> {
  const priceCents = isPass(product) ? passPrice(product) : await getSetting("price.enhanced_report_cents");
  if (!(await flag("flag.premium_checkout"))) return { enabled: false, reason: "Premium checkout is switched off.", priceCents, currencies: [] };
  if (!env.nowpaymentsApiKey || !env.nowpaymentsIpnSecret) return { enabled: false, reason: "Payment provider is not configured.", priceCents, currencies: [] };
  if (!minCache || Date.now() - minCache.at > 10 * 60_000) {
    const list = await getSetting("payments.currencies");
    const mins = await Promise.all(list.map((c) => minAmount(c)));
    minCache = { at: Date.now(), list: list.map((c, i) => ({ currency: c, minUsd: mins[i]?.minUsd ?? NaN, ok: false })) };
  }
  const price = priceCents / 100;
  // 15% headroom so a small rate move between quote and payment cannot drop below the provider minimum.
  const currencies = minCache.list.map((m) => ({ ...m, ok: Number.isFinite(m.minUsd) && m.minUsd * 1.15 <= price }));
  if (!currencies.some((c) => c.ok)) return { enabled: false, reason: "No supported currency can currently process this amount.", priceCents, currencies };
  return { enabled: true, priceCents, currencies };
}

export function resetCheckoutCache() { minCache = null; }

export async function createOrder(user: User, casePublicId: string, quote?: { priceCents: number; days: number }): Promise<Order> {
  if (user.restrictCheckout) throw new HttpError(403, "Checkout is restricted on your account. Contact support to appeal.", "restricted");
  const opts = await checkoutOptions();
  const monitoringDays = await getSetting("premium.monitoring_days");
  if (quote && (quote.priceCents !== opts.priceCents || quote.days !== monitoringDays)) {
    throw new HttpError(409, "The offer has changed. Reload checkout to review the new price and duration.", "offer_changed");
  }
  if (!opts.enabled) throw new HttpError(503, opts.reason ?? "Checkout is unavailable.", "checkout_disabled");
  const c = await db.case.findFirst({ where: { publicId: casePublicId, reporterId: user.id, removedAt: null } });
  if (!c) throw new HttpError(404, "Case not found.", "not_found");
  if (c.enhanced) throw new HttpError(409, "This case already has an Enhanced Report.", "already_enhanced");
  const rl = await rateLimit(`order:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many checkout attempts. Try again later.", "rate_limited");

  // Price is decided here, on the server, from settings — never from the client.
  const order = await db.order.create({ data: { publicId: publicId("ORD"), userId: user.id, product: PRODUCT, monitoringDays, caseId: c.id, priceUsdCents: opts.priceCents, payCurrency: null, channel: user.acquisitionChannel, country: user.country } });
  try {
    const inv = await createInvoice({ priceUsd: opts.priceCents / 100, orderId: order.publicId, description: "CS2Police Enhanced Report (one-time)" });
    return await db.order.update({ where: { id: order.id }, data: { status: "INVOICED", providerInvoiceId: inv.id, invoiceUrl: inv.invoiceUrl } });
  } catch (e) {
    await db.order.update({ where: { id: order.id }, data: { status: "FAILED", reconcileNote: "Invoice creation failed at provider" } });
    throw new HttpError(502, "The payment provider did not create an invoice. You have not been charged.", "provider_error");
  }
}

/** Hosted, opt-in crypto renewal. Never create a charge or store a wallet mandate. */
export async function predictionOrder(user: User, product: Pass = PASS) {
  const price = passPrice(product);
  if (user.restrictCheckout || !await canSell(await schedule()) || !(await checkoutOptions(product)).enabled)
    throw new HttpError(403, "Checkout unavailable", "offline");
  if (!(await rateLimit("order:"+user.id, 10, 3600)).ok) throw new HttpError(429, "Please wait", "rate_limited");
  const order = await db.$transaction(async tx => {
    await lockAccount(tx, user.id);
    const pending = await tx.order.findFirst({ where: {
      userId: user.id, product, OR: [
        { status: { in: ["WAITING", "CONFIRMING", "PARTIALLY_PAID"] } },
        { status: { in: ["CREATED", "INVOICED"] }, createdAt: { gt: new Date(Date.now()-3600000) } },
      ],
    }, orderBy: { createdAt: "desc" } });
    if (pending) {
      if (pending.status === "CREATED") throw new HttpError(409,"Invoice pending","pending");
      return pending;
    }
    return tx.order.create({ data: { publicId: publicId("ORD"), userId: user.id, product,
      priceUsdCents: price, channel: user.acquisitionChannel, country: user.country } });
  });
  if (order.status !== "CREATED") return order;
  let invoice;
  try {
    invoice = await createInvoice({ priceUsd: price / 100, orderId: order.publicId,
      description: "CS2Police GuessFC " + (product === ULTIMATE ? "Ultimate" : "Premium") + " predictions, one prepaid month" });
  } catch {
    await db.order.updateMany({ where: { id: order.id, status: "CREATED" }, data: { status: "FAILED" } });
    throw new HttpError(502, "Invoice unavailable", "offline");
  }
  await db.order.updateMany({ where: { id: order.id, status: "CREATED" },
    data: { status: "INVOICED", providerInvoiceId: invoice.id, invoiceUrl: invoice.invoiceUrl } });
  return db.order.findUniqueOrThrow({ where: { id: order.id } });
}

const STATUS_MAP: Record<string, OrderStatus> = {
  waiting: "WAITING", confirming: "CONFIRMING", confirmed: "CONFIRMING", sending: "CONFIRMING",
  partially_paid: "PARTIALLY_PAID", finished: "CONFIRMED", failed: "FAILED", expired: "EXPIRED", refunded: "REFUNDED",
};
const RANK: Record<OrderStatus, number> = { CREATED: 0, INVOICED: 1, WAITING: 2, CONFIRMING: 3, PARTIALLY_PAID: 3, EXPIRED: 4, FAILED: 4, CONFIRMED: 5, REFUND_REQUESTED: 6, REFUNDED: 7 };

export type IpnResult = { http: number; result: string };
type Confirm = (paymentId: string) => Promise<ProviderPayment | null>;

/**
 * Webhook processing: signature → replay/idempotency → order + amount + currency matching →
 * monotonic status transition → independent provider confirmation → fulfilment exactly once.
 */
export async function handleIpn(raw: unknown, signature: string | null, confirm: Confirm = getPayment): Promise<IpnResult> {
  const valid = verifyIpn(raw, signature, env.nowpaymentsIpnSecret);
  const p = (raw ?? {}) as ProviderPayment;
  const payloadRedacted = redact({ payment_id: p.payment_id, payment_status: p.payment_status, order_id: p.order_id, invoice_id: p.invoice_id, pay_currency: p.pay_currency, price_amount: p.price_amount, price_currency: p.price_currency, pay_amount: p.pay_amount, actually_paid: p.actually_paid, outcome_amount: p.outcome_amount, outcome_currency: p.outcome_currency, updated_at: p.updated_at }) as Prisma.InputJsonValue;

  if (!valid) {
    await db.paymentEvent.create({ data: { eventKey: `invalid:${sha256(JSON.stringify(raw) + Date.now() + Math.random())}`, signatureValid: false, payloadRedacted, result: "rejected_bad_signature" } }).catch(() => {});
    return { http: 401, result: "rejected_bad_signature" };
  }
  if (!p.payment_id || !p.payment_status || !p.order_id) return { http: 400, result: "rejected_malformed" };

  // Idempotency + replay safety: the same provider event is recorded and applied once.
  const eventKey = sha256(`${p.payment_id}|${p.payment_status}|${p.actually_paid ?? ""}|${p.order_id}`);
  const order = await db.order.findUnique({ where: { publicId: String(p.order_id) } });
  try {
    await db.paymentEvent.create({ data: { eventKey, orderId: order?.id, signatureValid: true, payloadRedacted, result: "received" } });
  } catch {
    return { http: 200, result: "duplicate_ignored" };
  }
  const done = async (result: string, http = 200): Promise<IpnResult> => {
    await db.paymentEvent.update({ where: { eventKey }, data: { result, processedAt: new Date() } });
    return { http, result };
  };

  if (!order) return done("unknown_order");
  const next = STATUS_MAP[String(p.payment_status)];
  if (!next) return done("ignored_unknown_status");

  // Order / amount / currency matching.
  const priceOk = Number(p.price_amount) === order.priceUsdCents / 100 && String(p.price_currency ?? "").toLowerCase() === "usd";
  const currencyOk = !order.payCurrency || String(p.pay_currency ?? "").toLowerCase() === order.payCurrency.toLowerCase();
  if (!priceOk || !currencyOk) {
    await db.order.update({ where: { id: order.id }, data: { reconcileNote: `Mismatch on webhook: price_ok=${priceOk} currency_ok=${currencyOk}. Needs manual reconciliation.` } });
    return done("mismatch_needs_reconciliation");
  }
  if (order.providerPaymentId && order.providerPaymentId !== String(p.payment_id) && RANK[order.status] >= RANK.CONFIRMED) return done("ignored_other_payment_after_confirmation");
  if (RANK[next] < RANK[order.status] || (order.status === "CONFIRMED" && next !== "REFUNDED")) return done("ignored_stale_transition");

  const paidCurrency = String(p.pay_currency ?? "").toLowerCase();
  const base = {
    providerPaymentId: String(p.payment_id),
    // The coin is chosen on the hosted invoice, so record whatever they actually paid.
    ...(order.payCurrency || !paidCurrency ? {} : { payCurrency: paidCurrency }),
    payAmount: p.pay_amount ?? undefined,
    actuallyPaid: p.actually_paid ?? undefined,
    outcomeAmount: p.outcome_amount ?? undefined,
    outcomeCurrency: p.outcome_currency ?? undefined,
    txId: p.payin_hash ?? undefined,
    feeAmount: p.fee ? (p.fee.depositFee ?? 0) + (p.fee.withdrawalFee ?? 0) + (p.fee.serviceFee ?? 0) : undefined,
    feeCurrency: p.fee?.currency ?? undefined,
  };

  if (next === "CONFIRMED") {
    // Defence in depth: never fulfil on the webhook alone — ask the provider directly.
    const live = await confirm(String(p.payment_id));
    const passMismatch = isPass(order.product) && (!live || String(live.payment_id) !== String(p.payment_id) ||
      live.price_currency?.toLowerCase() !== "usd" || !live.pay_currency || live.pay_currency.toLowerCase() !== paidCurrency ||
      (live.invoice_id != null && String(live.invoice_id) !== order.providerInvoiceId) ||
      !(Number(live.pay_amount) > 0 && Number(live.actually_paid) >= Number(live.pay_amount)));
    if (passMismatch || !live || live.payment_status !== "finished" || String(live.order_id) !== order.publicId || Number(live.price_amount) !== order.priceUsdCents / 100) {
      await db.order.update({ where: { id: order.id }, data: { ...base, status: "CONFIRMING", reconcileNote: "Webhook said finished but provider confirmation did not match yet." } });
      return done("awaiting_provider_confirmation", 202);
    }
    const over = Number(p.actually_paid ?? 0) > Number(p.pay_amount ?? 0) && Number(p.pay_amount ?? 0) > 0;
    await fulfil(order.id, { ...base, reconcileNote: over ? "Overpaid: customer sent more than invoiced. Review for a goodwill refund via the provider." : undefined });
    return done("fulfilled");
  }

  if (next === "REFUNDED") {
    await db.$transaction(async (tx) => {
      await tx.order.update({ where: { id: order.id }, data: { ...base, status: "REFUNDED" } });
      await tx.entitlement.updateMany({ where: { orderId: order.id, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: "Refunded by provider" } });
      if (order.caseId) await tx.case.update({ where: { id: order.caseId }, data: { enhanced: false } }).catch(() => {});
      await audit({ action: "order.refunded", subjectType: "Order", subjectId: order.id, before: { status: order.status }, after: { status: "REFUNDED" }, reason: "provider webhook" }, tx);
    });
    return done("refunded");
  }

  await db.order.update({
    where: { id: order.id },
    data: { ...base, status: next, reconcileNote: next === "PARTIALLY_PAID" ? "Underpaid: customer sent less than invoiced. Not fulfilled. Customer can complete payment or request a refund via support." : next === "EXPIRED" ? "Invoice expired without full payment." : order.reconcileNote },
  });
  return done(`status_${next.toLowerCase()}`);
}

/** Fulfilment is transactional and idempotent (unique entitlement per order+product). */
export async function fulfil(orderId: string, extra: Prisma.OrderUpdateInput = {}): Promise<void> {
  const pending = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const days = pending.monitoringDays ?? await getSetting("premium.monitoring_days");
  const target = pending.caseId && !pending.confirmedAt ? await db.case.findUnique({ where: { id: pending.caseId }, select: { targetSteamId: true } }) : null;
  // An unavailable provider leaves the watch due immediately, never invent a clean baseline.
  const snapshot = target && env.steamApiKey ? await fetchBans([target.targetSteamId]).catch(() => []) : [];
  const initial = banFingerprint(snapshot.find(b => b.steamId === target?.targetSteamId));
  const baseline = initial ? { lastBans: initial, lastCheckedAt: new Date() } : {};
  await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (isPass(order.product)) {
      if (order.priceUsdCents !== passPrice(order.product) || order.caseId) throw new Error("Invalid prediction order");
      await lockAccount(tx, order.userId);
      const now = new Date();
      const changed = await tx.order.updateMany({ where: { id: order.id, confirmedAt: null,
        status: { notIn: ["REFUND_REQUESTED","REFUNDED"] } }, data: { status: "CONFIRMED", confirmedAt: now } });
      if (!changed.count) return;
      await tx.order.update({ where: { id: order.id }, data: extra });
      const period = passPeriod(now, await nextStart(tx,order.userId,now));
      await tx.entitlement.create({ data: { userId: order.userId, product: order.product, source: "ORDER", orderId, ...period } });
      await audit({ action: "order.fulfilled", subjectType: "Order", subjectId: orderId,
        after: { product: order.product, expiresAt: period.expiresAt.toISOString() }, reason: "payment confirmed" }, tx);
      return;
    }
    if (order.product !== PRODUCT) throw new Error("Unknown product");
    const already = await tx.entitlement.findUnique({ where: { orderId_product: { orderId, product: PRODUCT } } });
    await tx.order.update({ where: { id: orderId }, data: { ...extra, status: "CONFIRMED", confirmedAt: order.confirmedAt ?? new Date() } });
    if (already) return;
    const expiresAt = new Date(Date.now() + days * 86400_000);
    await tx.entitlement.create({ data: { userId: order.userId, product: PRODUCT, source: "ORDER", orderId, caseId: order.caseId, expiresAt } });
    if (order.caseId) {
      const c = await tx.case.update({ where: { id: order.caseId }, data: { enhanced: true } });
      await tx.watchlistItem.upsert({
        where: { userId_targetSteamId: { userId: order.userId, targetSteamId: c.targetSteamId } },
        create: { ...baseline, userId: order.userId, targetSteamId: c.targetSteamId, targetName: c.targetName, source: "enhanced", expiresAt, notify: true },
        update: { source: "enhanced" },
      });
      await tx.watchlistItem.updateMany({
        where: { userId: order.userId, targetSteamId: c.targetSteamId, OR: [{ expiresAt: null }, { expiresAt: { lt: expiresAt } }] },
        data: { expiresAt },
      });
    }
    await tx.notification.create({ data: { userId: order.userId, type: "order_confirmed", subject: `Enhanced Report · ${days} days of monitoring`, body: `Payment of USD ${(order.priceUsdCents / 100).toFixed(2)} for ${order.publicId} was confirmed. Monitoring ends ${expiresAt.toISOString()}. See your dashboard for changes to public Steam ban records. No report was sent.`, status: "SENT", sentAt: new Date() } });
    await audit({ action: "order.fulfilled", subjectType: "Order", subjectId: orderId, after: { product: PRODUCT, caseId: order.caseId }, reason: "payment confirmed" }, tx);
  });
}

/** Admin/manual entitlement path (no payment involved), always with a reason and audit record. */
export async function grantEntitlement(p: { userId: string; caseId?: string | null; grantedById: string; grantedByRole: string; reason: string }) {
  const days = await getSetting("premium.monitoring_days");
  const expiresAt = new Date(Date.now() + days * 86400_000);
  return db.$transaction(async (tx) => {
    const e = await tx.entitlement.create({ data: { userId: p.userId, product: PRODUCT, source: "ADMIN_GRANT", caseId: p.caseId ?? null, grantedById: p.grantedById, reason: p.reason, expiresAt } });
    if (p.caseId) {
      const c = await tx.case.update({ where: { id: p.caseId }, data: { enhanced: true } });
      await tx.watchlistItem.upsert({ where: { userId_targetSteamId: { userId: p.userId, targetSteamId: c.targetSteamId } }, create: { userId: p.userId, targetSteamId: c.targetSteamId, targetName: c.targetName, source: "enhanced", expiresAt, notify: true }, update: { source: "enhanced", expiresAt, notify: true } });
    }
    await audit({ actorId: p.grantedById, actorRole: p.grantedByRole, action: "entitlement.grant", subjectType: "User", subjectId: p.userId, after: { entitlementId: e.id, caseId: p.caseId ?? null, expiresAt }, reason: p.reason }, tx);
    return e;
  });
}

export async function revokeEntitlement(p: { entitlementId: string; revokedById: string; revokedByRole: string; reason: string }) {
  return db.$transaction(async (tx) => {
    const e = await tx.entitlement.findUniqueOrThrow({ where: { id: p.entitlementId } });
    if (e.revokedAt) return e;
    const u = await tx.entitlement.update({ where: { id: e.id }, data: { revokedAt: new Date(), revokedById: p.revokedById, revokeReason: p.reason } });
    if (e.caseId) {
      const c = await tx.case.update({ where: { id: e.caseId }, data: { enhanced: false } }).catch(() => null);
      // The extended monitoring that came with the entitlement ends with it.
      if (c) await tx.watchlistItem.updateMany({ where: { userId: e.userId, targetSteamId: c.targetSteamId, source: "enhanced" }, data: { source: "free", expiresAt: null } });
    }
    await audit({ actorId: p.revokedById, actorRole: p.revokedByRole, action: "entitlement.revoke", subjectType: "User", subjectId: e.userId, before: { entitlementId: e.id, revokedAt: null }, after: { revokedAt: u.revokedAt }, reason: p.reason }, tx);
    return u;
  });
}
