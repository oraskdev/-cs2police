import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Order, OrderStatus, User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { ProviderPayment } from "@/lib/payments/nowpayments";
import type { Actor } from "@/lib/admin/safety";
import {
  addReconcileNote, cancelRefundRequest, conversionFunnel, grantOrderEntitlement, needsReconciliationWhere, ordersCsv, orderCsvRow, recordRefundCompleted,
  reconcileOrder, reportRange, requestRefund, retryPaymentEvent, revenueReport, revokeOrderEntitlement, setEnhancedPrice,
} from "@/lib/admin/finance";

// Synthetic data only. Distinct SteamID block + run tag so parallel suites never collide.
const TAG = `FT${Date.now().toString(36).toUpperCase()}`;
const sid = (n: number) => `765611980000171${String(n).padStart(2, "0")}`;
let admin: User, buyer: User, other: User;
let actor: Actor;
let seq = 0;
const getCalls: string[] = [];

const fake = (p: Partial<ProviderPayment> | null) => async (id: string) => { getCalls.push(id); return p ? ({ payment_id: id, payment_status: "waiting", ...p } as ProviderPayment) : null; };
const never = async (): Promise<ProviderPayment | null> => { throw new Error("provider must not be called"); };

async function mkCase(u: User) {
  return db.case.create({ data: { publicId: `CSP-${TAG}${++seq}`, reporterId: u.id, targetSteamId: sid(90 + (seq % 9)), reason: "griefing" } });
}
async function mkOrder(data: Partial<Order> & { status: OrderStatus }, withCase = false) {
  const c = withCase ? await mkCase(buyer) : null;
  return db.order.create({ data: { publicId: `ORD-${TAG}${++seq}`, userId: buyer.id, product: "enhanced_report", priceUsdCents: 299, payCurrency: "ltc", caseId: c?.id, ...data } as never });
}
const live = (o: Order, over: Partial<ProviderPayment> = {}): Partial<ProviderPayment> => ({ payment_status: "finished", order_id: o.publicId, price_amount: 2.99, price_currency: "usd", pay_currency: "ltc", pay_amount: 0.03, actually_paid: 0.03, payin_hash: "0xabc", ...over });
const fresh = (o: Order) => db.order.findUniqueOrThrow({ where: { id: o.id } });
const ents = (o: Order) => db.entitlement.findMany({ where: { orderId: o.id } });

beforeAll(async () => {
  const mk = (n: number, role: User["role"]) => db.user.create({ data: { steamId: sid(n), personaName: `fin-test-${n}`, role } });
  await db.user.deleteMany({ where: { steamId: { in: [sid(1), sid(2), sid(3)] }, orders: { none: {} } } });
  [admin, buyer, other] = await Promise.all([mk(1, "ADMIN"), mk(2, "USER"), mk(3, "USER")]);
  actor = { id: admin.id, role: admin.role, log: (a) => audit({ ...a, actorId: admin.id, actorRole: admin.role }) };
});

afterAll(async () => {
  const ids = [admin, buyer, other].filter(Boolean).map((u) => u.id);
  await db.paymentEvent.deleteMany({ where: { eventKey: { startsWith: `test:${TAG}` } } });
  await db.ticket.deleteMany({ where: { userId: { in: ids } } });
  await db.entitlement.deleteMany({ where: { userId: { in: ids } } });
  await db.order.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("reconcile against the provider", () => {
  it("fulfils when the provider says finished and order id, price, currency and amount match", async () => {
    const o = await mkOrder({ status: "CONFIRMING", providerPaymentId: `${TAG}-p1` }, true);
    const r = await reconcileOrder(o.id, actor, fake(live(o)));
    expect(r.outcome).toBe("fulfilled");
    const after = await fresh(o);
    expect(after.status).toBe("CONFIRMED");
    expect(after.confirmedAt).not.toBeNull();
    expect(after.txId).toBe("0xabc");
    expect(await ents(o)).toHaveLength(1);
    expect((await db.case.findUniqueOrThrow({ where: { id: o.caseId! } })).enhanced).toBe(true);
    const log = await db.auditLog.findMany({ where: { subjectType: "Order", subjectId: o.id, actorId: admin.id } });
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["order.recheck", "order.reconcile_fulfil"]));

    // Idempotent: a second run changes nothing and grants nothing twice.
    const again = await reconcileOrder(o.id, actor, fake(live(o)));
    expect(again.outcome).toBe("already_confirmed");
    expect(await ents(o)).toHaveLength(1);
  });

  it("does not fulfil while the provider reports anything other than finished", async () => {
    for (const st of ["waiting", "confirming", "confirmed", "sending", "partially_paid", "expired", "failed"]) {
      const o = await mkOrder({ status: "WAITING", providerPaymentId: `${TAG}-nf-${st}` });
      const r = await reconcileOrder(o.id, actor, fake(live(o, { payment_status: st })));
      expect(r.outcome, st).toBe("no_change");
      expect((await fresh(o)).status, st).toBe("WAITING");
      expect(await ents(o), st).toHaveLength(0);
    }
  });

  it.each([
    ["price", { price_amount: 0.01 }],
    ["price currency", { price_currency: "eur" }],
    ["order id", { order_id: "ORD-SOMEONEELSE" }],
    ["pay currency", { pay_currency: "doge" }],
    ["underpaid", { actually_paid: 0.01 }],
  ])("refuses to fulfil a finished payment on %s mismatch and flags it", async (_n, over) => {
    const o = await mkOrder({ status: "CONFIRMING", providerPaymentId: `${TAG}-mm${seq}` });
    const r = await reconcileOrder(o.id, actor, fake(live(o, over as Partial<ProviderPayment>)));
    expect(r.outcome).toBe("mismatch");
    const after = await fresh(o);
    expect(after.status).toBe("CONFIRMING");
    expect(after.reconcileNote).toMatch(/mismatch/i);
    expect(await ents(o)).toHaveLength(0);
    expect(await db.order.count({ where: { id: o.id, ...needsReconciliationWhere() } })).toBe(1);
  });

  it("says so when there is no payment id, and changes nothing when the provider is unreachable", async () => {
    const a = await mkOrder({ status: "INVOICED" });
    expect((await reconcileOrder(a.id, actor, never)).outcome).toBe("no_payment_id");
    const b = await mkOrder({ status: "WAITING", providerPaymentId: `${TAG}-down` });
    expect((await reconcileOrder(b.id, actor, fake(null))).outcome).toBe("provider_unavailable");
    expect((await fresh(b)).status).toBe("WAITING");
  });

  it("never re-confirms an order that is in the refund workflow", async () => {
    const o = await mkOrder({ status: "REFUNDED", providerPaymentId: `${TAG}-rf` });
    const r = await reconcileOrder(o.id, actor, fake(live(o)));
    expect(r.outcome).toBe("not_applicable");
    expect((await fresh(o)).status).toBe("REFUNDED");
    expect(await ents(o)).toHaveLength(0);
  });

  it("webhook retry uses the provider's live state, not the stored payload", async () => {
    const o = await mkOrder({ status: "WAITING" }, true);
    const ev = await db.paymentEvent.create({ data: { eventKey: `test:${TAG}:1`, orderId: o.id, signatureValid: true, result: "awaiting_provider_confirmation", payloadRedacted: { payment_id: `${TAG}-ev1`, payment_status: "finished", order_id: o.publicId } } });
    // Stored payload claims finished, provider says still waiting → nothing happens.
    expect((await retryPaymentEvent(ev.id, actor, fake(live(o, { payment_status: "waiting" })))).outcome).toBe("no_change");
    expect((await fresh(o)).status).toBe("WAITING");
    expect(getCalls.at(-1)).toBe(`${TAG}-ev1`);
    expect((await retryPaymentEvent(ev.id, actor, fake(live(o)))).outcome).toBe("fulfilled");
    expect((await fresh(o)).providerPaymentId).toBe(`${TAG}-ev1`);
    // Already confirmed → no longer retryable; invalid signatures are never retryable.
    await expect(retryPaymentEvent(ev.id, actor, never)).rejects.toMatchObject({ status: 409 });
    const o2 = await mkOrder({ status: "WAITING" });
    const bad = await db.paymentEvent.create({ data: { eventKey: `test:${TAG}:2`, orderId: o2.id, signatureValid: false, result: "rejected_bad_signature", payloadRedacted: { payment_id: "x" } } });
    await expect(retryPaymentEvent(bad.id, actor, never)).rejects.toMatchObject({ status: 409 });
  });
});

describe("refund workflow", () => {
  it("refuses to record a refund unless the provider reports refunded", async () => {
    const o = await mkOrder({ status: "WAITING", providerPaymentId: `${TAG}-r1` }, true);
    await reconcileOrder(o.id, actor, fake(live(o)));
    const req = await requestRefund(o.id, actor, "customer asked for a refund");
    expect(req.order.status).toBe("REFUND_REQUESTED");
    expect(await db.ticket.count({ where: { publicId: req.ticketRef, userId: buyer.id, category: "refund" } })).toBe(1);

    for (const st of ["finished", "confirmed", "sending", "failed", "partially_paid"]) {
      await expect(recordRefundCompleted(o.id, actor, "trying to record", fake(live(o, { payment_status: st }))), st).rejects.toMatchObject({ status: 409, code: "refund_unverified" });
    }
    await expect(recordRefundCompleted(o.id, actor, "trying to record", fake(null))).rejects.toMatchObject({ code: "provider_unavailable" });
    await expect(recordRefundCompleted(o.id, actor, "trying to record", fake(live(o, { payment_status: "refunded", order_id: "ORD-OTHER" })))).rejects.toMatchObject({ code: "refund_unverified" });
    await expect(recordRefundCompleted(o.id, actor, "", fake(live(o, { payment_status: "refunded" })))).rejects.toMatchObject({ code: "reason_required" });
    const mid = await fresh(o);
    expect(mid.status).toBe("REFUND_REQUESTED");
    expect((await ents(o)).every((e) => e.revokedAt === null)).toBe(true);

    // Provider confirms → recorded, entitlement revoked, case downgraded.
    const done = await recordRefundCompleted(o.id, actor, "provider dashboard shows refund", fake(live(o, { payment_status: "refunded" })));
    expect(done.status).toBe("REFUNDED");
    const e = await ents(o);
    expect(e).toHaveLength(1);
    expect(e[0].revokedAt).not.toBeNull();
    expect(e[0].revokedById).toBe(admin.id);
    expect((await db.case.findUniqueOrThrow({ where: { id: o.caseId! } })).enhanced).toBe(false);
    expect(await db.auditLog.count({ where: { action: "order.refund_recorded", subjectId: o.id } })).toBe(1);
    await expect(recordRefundCompleted(o.id, actor, "again please", never)).rejects.toMatchObject({ status: 409 });
  });

  it("cannot verify a refund without a provider payment id", async () => {
    const o = await mkOrder({ status: "CONFIRMED", confirmedAt: new Date() });
    await expect(recordRefundCompleted(o.id, actor, "no payment id", never)).rejects.toMatchObject({ code: "refund_unverified" });
    expect((await fresh(o)).status).toBe("CONFIRMED");
  });

  it("only allows a refund request where funds were received, and cancel restores the recorded status", async () => {
    const unpaid = await mkOrder({ status: "INVOICED" });
    await expect(requestRefund(unpaid.id, actor, "nothing was paid")).rejects.toMatchObject({ status: 409 });
    const partial = await mkOrder({ status: "PARTIALLY_PAID", actuallyPaid: 0.01 as never });
    await requestRefund(partial.id, actor, "underpaid, customer wants it back");
    expect((await cancelRefundRequest(partial.id, actor, "requested by mistake")).status).toBe("PARTIALLY_PAID");
    await expect(cancelRefundRequest(partial.id, actor, "not requested any more")).rejects.toMatchObject({ status: 409 });
  });
});

describe("entitlements and notes", () => {
  it("grants and revokes for the order's user only, with a reason", async () => {
    const o = await mkOrder({ status: "EXPIRED" }, true);
    await expect(grantOrderEntitlement(o.id, actor, "")).rejects.toMatchObject({ code: "reason_required" });
    const e = await grantOrderEntitlement(o.id, actor, "goodwill after provider outage");
    expect(e.userId).toBe(buyer.id);
    expect(e.source).toBe("ADMIN_GRANT");
    expect((await fresh(o)).status).toBe("EXPIRED"); // a grant never touches the payment status
    const foreign = await db.entitlement.create({ data: { userId: other.id, product: "enhanced_report", source: "ADMIN_GRANT" } });
    await expect(revokeOrderEntitlement(o.id, foreign.id, actor, "wrong user attempt")).rejects.toMatchObject({ status: 404 });
    const r = await revokeOrderEntitlement(o.id, e.id, actor, "granted in error");
    expect(r.revokedAt).not.toBeNull();
  });

  it("appends reconciliation notes without changing the status", async () => {
    const o = await mkOrder({ status: "WAITING" });
    await addReconcileNote(o.id, actor, "Customer emailed a tx hash");
    const u = await addReconcileNote(o.id, actor, "Second note here");
    expect(u.reconcileNote).toContain("Customer emailed a tx hash");
    expect(u.reconcileNote).toContain("Second note here");
    expect(u.status).toBe("WAITING");
    await expect(addReconcileNote(o.id, actor, "  ")).rejects.toMatchObject({ status: 400 });
  });

  it("rejects out-of-range prices before writing anything", async () => {
    for (const c of [99, 5001, 299.5, Number.NaN]) await expect(setEnhancedPrice(c, actor, "price change test")).rejects.toMatchObject({ status: 400 });
  });
});

describe("revenue aggregation", () => {
  // A window no other data can occupy.
  const range = { from: "2001-03-01", to: "2001-03-10", tz: "UTC" };
  const at = (d: string) => new Date(`2001-03-${d}Z`);

  it("separates confirmed revenue from pending value and keeps refunds out of both", async () => {
    await mkOrder({ status: "CONFIRMED", priceUsdCents: 299, createdAt: at("02T10:00:00"), confirmedAt: at("02T10:30:00"), country: "FI", channel: "organic" });
    await mkOrder({ status: "CONFIRMED", priceUsdCents: 499, createdAt: at("02T23:00:00"), confirmedAt: at("03T00:10:00"), country: "FI", channel: "reddit" });
    await mkOrder({ status: "WAITING", priceUsdCents: 299, createdAt: at("03T08:00:00"), country: "DE", channel: "organic" });
    await mkOrder({ status: "PARTIALLY_PAID", priceUsdCents: 299, createdAt: at("03T09:00:00"), country: null, channel: null });
    await mkOrder({ status: "INVOICED", priceUsdCents: 299, createdAt: at("04T09:00:00") });
    await mkOrder({ status: "CONFIRMING", priceUsdCents: 299, createdAt: at("04T09:00:00") });
    await mkOrder({ status: "CREATED", priceUsdCents: 299, createdAt: at("04T09:00:00") });
    await mkOrder({ status: "EXPIRED", priceUsdCents: 299, createdAt: at("04T09:00:00") });
    await mkOrder({ status: "FAILED", priceUsdCents: 299, createdAt: at("04T09:00:00") });
    await mkOrder({ status: "REFUNDED", priceUsdCents: 299, createdAt: at("05T09:00:00"), confirmedAt: at("05T09:30:00") });
    await mkOrder({ status: "REFUND_REQUESTED", priceUsdCents: 299, createdAt: at("05T09:00:00"), confirmedAt: at("05T09:30:00") });

    const r = await revenueReport(range);
    expect(r.confirmed).toEqual({ cents: 798, orders: 2 });
    expect(r.pending).toEqual({ cents: 1196, orders: 4 });
    expect(r.refunded).toEqual({ cents: 299, orders: 1 });
    expect(r.refundRequested).toEqual({ cents: 299, orders: 1 });
    expect(r.byDay).toHaveLength(10);
    const day = (d: string) => r.byDay.find((x) => x.day === d)!;
    expect(day("2001-03-02")).toMatchObject({ confirmedCents: 299, pendingCents: 0 });
    expect(day("2001-03-03")).toMatchObject({ confirmedCents: 499, pendingCents: 598 }); // dated by confirmation, not creation
    expect(day("2001-03-04")).toMatchObject({ confirmedCents: 0, pendingCents: 598, pendingOrders: 2 });
    expect(day("2001-03-05")).toMatchObject({ confirmedCents: 0, pendingCents: 0 });
    expect(day("2001-03-09")).toMatchObject({ confirmedCents: 0, confirmedOrders: 0, pendingCents: 0 });
    expect(r.byDay.reduce((a, d) => a + d.confirmedCents, 0)).toBe(r.confirmed.cents);
    expect(r.byDay.reduce((a, d) => a + d.pendingCents, 0)).toBe(r.pending.cents);
    expect(r.byCountry.find((c) => c.key === "FI")).toMatchObject({ confirmedCents: 798, pendingCents: 0 });
    expect(r.byCountry.find((c) => c.key === "DE")).toMatchObject({ confirmedCents: 0, pendingCents: 299 });
    expect(r.byCountry.find((c) => c.key === "Unknown")!.pendingCents).toBe(897);
    expect(r.byChannel.find((c) => c.key === "organic")).toMatchObject({ confirmedCents: 299, pendingCents: 299 });
    expect(r.byProduct).toEqual([expect.objectContaining({ key: "enhanced_report", confirmedCents: 798, pendingCents: 1196 })]);
  });

  it("buckets days in the selected timezone", async () => {
    // 2001-03-03 00:10 UTC is still 2 March in New York.
    const r = await revenueReport({ ...range, tz: "America/New_York" });
    expect(r.byDay.find((x) => x.day === "2001-03-02")!.confirmedCents).toBe(798);
    expect(r.byDay.find((x) => x.day === "2001-03-03")!.confirmedCents).toBe(0);
  });

  it("returns zeros, not gaps, for an empty window and a funnel with null rates", async () => {
    const empty = { from: "2001-06-01", to: "2001-06-03", tz: "UTC" };
    const r = await revenueReport(empty);
    expect(r.confirmed).toEqual({ cents: 0, orders: 0 });
    expect(r.byDay.map((d) => d.day)).toEqual(["2001-06-01", "2001-06-02", "2001-06-03"]);
    const f = await conversionFunnel(empty);
    expect(f.steps.map((s) => s.count)).toEqual([0, 0, 0, 0]);
    expect(f.steps.every((s) => s.rate === null)).toBe(true);
  });

  it("counts funnel steps for the window", async () => {
    await db.case.create({ data: { publicId: `CSP-${TAG}F1`, reporterId: buyer.id, targetSteamId: sid(98), reason: "griefing", createdAt: new Date("2001-09-02T00:00:00Z") } });
    await db.case.create({ data: { publicId: `CSP-${TAG}F2`, reporterId: buyer.id, targetSteamId: sid(99), reason: "griefing", createdAt: new Date("2001-09-02T00:00:00Z") } });
    await mkOrder({ status: "CONFIRMED", createdAt: new Date("2001-09-02T01:00:00Z"), confirmedAt: new Date("2001-09-02T02:00:00Z"), providerInvoiceId: `${TAG}-inv1` });
    const f = await conversionFunnel({ from: "2001-09-01", to: "2001-09-03", tz: "UTC" });
    expect(f.steps.map((s) => s.count)).toEqual([2, 1, 1, 1]);
    expect(f.steps.map((s) => s.rate)).toEqual([null, 0.5, 1, 1]);
  });

  it("normalises report ranges", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    expect(reportRange({}, now)).toEqual({ from: "2026-11-07", to: "2026-12-06", tz: "UTC", days: 30 });
    expect(reportRange({ days: 90 }, now).days).toBe(90);
    expect(reportRange({ from: "2026-12-05", to: "2026-12-01", tz: "Mars/Olympus" }, now)).toMatchObject({ from: "2026-12-01", to: "2026-12-05", tz: "UTC" });
    expect(reportRange({ from: "1999-01-01", to: "2026-12-06" }, now).days).toBe(366);
  });
});

describe("CSV accounting export", () => {
  it("neutralises spreadsheet formulas and exposes internal ids only", async () => {
    const created = new Date("2001-04-02T10:00:00Z");
    const o = await mkOrder({ status: "CONFIRMED", createdAt: created, confirmedAt: created, txId: '=HYPERLINK("http://evil.example","x")', payCurrency: "+ltc", product: "@enhanced", payAmount: 0.03 as never, actuallyPaid: 0.03 as never, feeAmount: 0.0001 as never, feeCurrency: "ltc", outcomeAmount: 2.9 as never, outcomeCurrency: "usdt" });
    const { csv, rows } = await ordersCsv({ from: new Date("2001-04-01T00:00:00Z"), to: new Date("2001-04-03T00:00:00Z") }, actor);
    expect(rows).toBe(1);
    const [head, line] = csv.trim().split("\n");
    expect(head).toBe("order_id,date,user_id,product,usd_price,status,pay_currency,pay_amount,actually_paid,fee,outcome,tx_id,confirmed_at");
    expect(line).toContain(`"'=HYPERLINK(""http://evil.example"",""x"")"`);
    expect(line).toContain(",'+ltc,");
    expect(line).toContain(",'@enhanced,");
    expect(line).not.toMatch(/(^|,)[=+@-]/);
    expect(line).toContain(buyer.id);
    expect(csv).not.toContain(buyer.steamId);
    expect(csv).not.toContain(buyer.personaName);
    expect(orderCsvRow(o)).toMatchObject({ usd_price: "2.99", pay_amount: "0.03", fee: "0.0001 ltc", outcome: "2.9 usdt" });
    expect(await db.auditLog.count({ where: { action: "finance.export", actorId: admin.id } })).toBeGreaterThan(0);
  });
});
