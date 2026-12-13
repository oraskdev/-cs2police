import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { signIpn, type ProviderPayment } from "@/lib/payments/nowpayments";
import { handleIpn } from "@/lib/payments/orders";
import { createCase, getOwnCase, viewCase } from "@/lib/cases";
import { buildLoginRedirect, returnUrl, STEAM_OPENID_ENDPOINT, verifyAssertion } from "@/lib/steam/openid";
import { enqueue, runOne } from "@/lib/jobs/queue";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { upsertUserFromSteam } from "@/lib/users";
import { banFingerprint, diffBans } from "@/lib/watchlist";
import { decrypt } from "@/lib/crypto";

// Synthetic accounts only (never real users). Unique block per suite.
const TAG = `CT${Date.now().toString(36).toUpperCase()}`;
const sid = (n: number) => `765611980000272${String(n).padStart(2, "0")}`;
const SECRET = "test-ipn-secret";
let alice: User, bob: User;
let seq = 0;

beforeAll(async () => {
  await db.user.deleteMany({ where: { steamId: { in: [sid(1), sid(2)] } } }).catch(() => {});
  alice = await db.user.create({ data: { steamId: sid(1), personaName: "core-alice" } });
  bob = await db.user.create({ data: { steamId: sid(2), personaName: "core-bob" } });
});
afterAll(async () => {
  const ids = [alice.id, bob.id];
  await db.paymentEvent.deleteMany({ where: { order: { userId: { in: ids } } } });
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  await db.watchlistItem.deleteMany({ where: { userId: { in: ids } } });
  await db.entitlement.deleteMany({ where: { userId: { in: ids } } });
  await db.order.deleteMany({ where: { userId: { in: ids } } });
  await db.case.deleteMany({ where: { reporterId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.job.deleteMany({ where: { type: { startsWith: `test.${TAG}` } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: `test:${TAG}` } } });
  await db.$disconnect();
});

async function mkOrder(withCase = true) {
  const c = withCase ? await db.case.create({ data: { publicId: `CSP-${TAG}${++seq}`, reporterId: alice.id, targetSteamId: sid(50 + seq), reason: "aim_hacking" } }) : null;
  return db.order.create({ data: { publicId: `ORD-${TAG}${++seq}`, userId: alice.id, product: "enhanced_report", priceUsdCents: 299, payCurrency: "ltc", status: "INVOICED", caseId: c?.id } });
}
const ipn = (orderId: string, over: Partial<ProviderPayment> = {}) => ({ payment_id: 900000 + ++seq, payment_status: "finished", order_id: orderId, price_amount: 2.99, price_currency: "usd", pay_currency: "ltc", pay_amount: 0.03, actually_paid: 0.03, ...over });
const confirmOk = (p: Record<string, unknown>) => async () => ({ ...p, payment_status: "finished" }) as ProviderPayment;
const neverConfirm = async (): Promise<ProviderPayment | null> => { throw new Error("provider must not be called"); };

describe("payment webhook (NOWPayments IPN)", () => {
  it("rejects a forged signature, records it, and never fulfils", async () => {
    const o = await mkOrder();
    const p = ipn(o.publicId);
    const r = await handleIpn(p, signIpn(p, "attacker-secret"), neverConfirm);
    expect(r).toEqual({ http: 401, result: "rejected_bad_signature" });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("INVOICED");
    expect(await db.entitlement.count({ where: { orderId: o.id } })).toBe(0);
  });
  it("rejects a missing signature", async () => {
    const o = await mkOrder();
    expect((await handleIpn(ipn(o.publicId), null, neverConfirm)).http).toBe(401);
  });
  it("does not fulfil on waiting / confirming / partially paid / expired", async () => {
    for (const [status, expected] of [["waiting", "WAITING"], ["confirming", "CONFIRMING"], ["partially_paid", "PARTIALLY_PAID"], ["expired", "EXPIRED"]] as const) {
      const o = await mkOrder();
      const p = ipn(o.publicId, { payment_status: status, actually_paid: status === "partially_paid" ? 0.01 : 0 });
      const r = await handleIpn(p, signIpn(p, SECRET), neverConfirm);
      expect(r.http).toBe(200);
      const after = await db.order.findUniqueOrThrow({ where: { id: o.id } });
      expect(after.status).toBe(expected);
      expect(await db.entitlement.count({ where: { orderId: o.id } })).toBe(0);
      if (status === "partially_paid") expect(after.reconcileNote).toMatch(/Underpaid/);
    }
  });
  it("fulfils exactly once on finished + provider confirmation; replays and duplicates are ignored", async () => {
    const o = await mkOrder();
    const p = ipn(o.publicId);
    const sig = signIpn(p, SECRET);
    expect(await handleIpn(p, sig, confirmOk(p))).toEqual({ http: 200, result: "fulfilled" });
    expect(await handleIpn(p, sig, neverConfirm)).toEqual({ http: 200, result: "duplicate_ignored" });
    const p2 = { ...p, actually_paid: 0.031 }; // a different event for the same payment
    const r2 = await handleIpn(p2, signIpn(p2, SECRET), neverConfirm);
    expect(r2.result).toBe("ignored_stale_transition");
    const after = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    const kase = await db.case.findUniqueOrThrow({ where: { id: after.caseId! } });
    expect(after.status).toBe("CONFIRMED");
    expect(kase.enhanced).toBe(true);
    expect(await db.entitlement.count({ where: { orderId: o.id } })).toBe(1);
    expect(await db.watchlistItem.count({ where: { userId: alice.id, targetSteamId: kase.targetSteamId, source: "enhanced" } })).toBe(1);
  });
  it("holds fulfilment when the provider does not confirm the webhook", async () => {
    const o = await mkOrder();
    const p = ipn(o.publicId);
    const r = await handleIpn(p, signIpn(p, SECRET), async () => ({ ...p, payment_status: "confirming" }) as ProviderPayment);
    expect(r).toEqual({ http: 202, result: "awaiting_provider_confirmation" });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("CONFIRMING");
    expect(await db.entitlement.count({ where: { orderId: o.id } })).toBe(0);
    const r2 = await handleIpn({ ...p, payment_id: Number(p.payment_id) + 5000 }, signIpn({ ...p, payment_id: Number(p.payment_id) + 5000 }, SECRET), async () => null);
    expect(r2.http).toBe(202);
  });
  it("flags amount and currency mismatches for reconciliation instead of fulfilling", async () => {
    for (const over of [{ price_amount: 0.01 }, { price_currency: "eur" }, { pay_currency: "doge" }]) {
      const o = await mkOrder();
      const p = ipn(o.publicId, over);
      expect((await handleIpn(p, signIpn(p, SECRET), neverConfirm)).result).toBe("mismatch_needs_reconciliation");
      const after = await db.order.findUniqueOrThrow({ where: { id: o.id } });
      expect(after.status).toBe("INVOICED");
      expect(after.reconcileNote).toMatch(/Mismatch/);
    }
  });
  it("ignores late/out-of-order events and unknown orders; records overpayment", async () => {
    const o = await mkOrder();
    const fin = ipn(o.publicId, { actually_paid: 0.05 });
    expect((await handleIpn(fin, signIpn(fin, SECRET), confirmOk(fin))).result).toBe("fulfilled");
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).reconcileNote).toMatch(/Overpaid/);
    const late = { ...fin, payment_status: "waiting" };
    expect((await handleIpn(late, signIpn(late, SECRET), neverConfirm)).result).toBe("ignored_stale_transition");
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("CONFIRMED");
    const ghost = ipn(`ORD-${TAG}-missing`);
    expect((await handleIpn(ghost, signIpn(ghost, SECRET), neverConfirm)).result).toBe("unknown_order");
    await db.paymentEvent.deleteMany({ where: { orderId: null, result: { in: ["unknown_order", "rejected_bad_signature"] } } });
  });
  it("revokes access on a provider refund", async () => {
    const o = await mkOrder();
    const fin = ipn(o.publicId);
    await handleIpn(fin, signIpn(fin, SECRET), confirmOk(fin));
    const ref = { ...fin, payment_status: "refunded" };
    expect((await handleIpn(ref, signIpn(ref, SECRET), neverConfirm)).result).toBe("refunded");
    const after = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { entitlements: true } });
    expect(after.status).toBe("REFUNDED");
    expect((await db.case.findUniqueOrThrow({ where: { id: after.caseId! } })).enhanced).toBe(false);
    expect(after.entitlements.every((e) => e.revokedAt)).toBe(true);
  });
});

describe("cases: privacy, dedupe and object-level authorization", () => {
  const target = sid(77);
  it("creates a private case with encrypted evidence and de-duplicates repeats", async () => {
    const a = await createCase(alice, { targetSteamId: target, reason: "wall_hacking", evidence: "Round 9: tracked through smoke (synthetic)" });
    expect(a.deduplicated).toBe(false);
    expect(a.case.evidenceEnc).toBeTruthy();
    expect(a.case.evidenceEnc).not.toContain("Round 9");
    expect(decrypt(a.case.evidenceEnc!)).toContain("Round 9");
    const again = await createCase(alice, { targetSteamId: target, reason: "wall_hacking" });
    expect(again.deduplicated).toBe(true);
    expect(again.case.id).toBe(a.case.id);
    expect(JSON.stringify(viewCase(a.case))).not.toContain(alice.id);
  });
  it("blocks IDOR: another user cannot load the case", async () => {
    const c = await db.case.findFirstOrThrow({ where: { reporterId: alice.id, targetSteamId: target } });
    await expect(getOwnCase(bob, c.publicId)).rejects.toMatchObject({ status: 404 });
    expect((await getOwnCase(alice, c.publicId)).id).toBe(c.id);
  });
  it("blocks self-reports, invalid ids and restricted accounts", async () => {
    await expect(createCase(alice, { targetSteamId: alice.steamId, reason: "griefing" })).rejects.toMatchObject({ code: "self_report" });
    await expect(createCase(alice, { targetSteamId: "123", reason: "griefing" })).rejects.toMatchObject({ status: 400 });
    await expect(createCase({ ...bob, restrictReporting: true }, { targetSteamId: target, reason: "griefing" })).rejects.toMatchObject({ status: 403 });
  });
  it("enforces the daily case limit", async () => {
    let limited = false;
    for (let i = 0; i < 40 && !limited; i++) {
      try { await createCase(bob, { targetSteamId: sid(10 + (i % 80)).replace(/..$/, String(10 + i)), reason: "griefing" }); }
      catch (e) { limited = (e as { status?: number }).status === 429; if (!limited) throw e; }
    }
    expect(limited).toBe(true);
    await db.rateLimit.deleteMany({ where: { key: `cases:${bob.id}` } });
  });
});

describe("Steam OpenID assertion verification", () => {
  const ID = sid(1);
  function assertion(state: string, over: Record<string, string> = {}) {
    const p = new URLSearchParams({
      state,
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "id_res",
      "openid.op_endpoint": STEAM_OPENID_ENDPOINT,
      "openid.claimed_id": `https://steamcommunity.com/openid/id/${ID}`,
      "openid.identity": `https://steamcommunity.com/openid/id/${ID}`,
      "openid.return_to": `${returnUrl()}?state=${state}`,
      "openid.response_nonce": `${new Date().toISOString().slice(0, 19)}Z${TAG}${++seq}`,
      "openid.assoc_handle": "1234567890",
      "openid.signed": "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
      "openid.sig": "c2ln",
      ...over,
    });
    return p;
  }
  const valid = async () => "ns:http://specs.openid.net/auth/2.0\nis_valid:true\n";
  const invalid = async () => "ns:http://specs.openid.net/auth/2.0\nis_valid:false\n";
  const { state } = buildLoginRedirect("/dashboard");

  it("accepts a valid assertion and returns only the SteamID", async () => {
    expect(await verifyAssertion(assertion(state), state, valid)).toEqual({ ok: true, steamId: ID });
  });
  it("rejects when Steam says the signature is invalid or is unreachable", async () => {
    expect(await verifyAssertion(assertion(state), state, invalid)).toEqual({ ok: false, error: "not_valid" });
    expect(await verifyAssertion(assertion(state), state, async () => { throw new Error("down"); })).toEqual({ ok: false, error: "provider_unreachable" });
  });
  it("rejects a replayed nonce", async () => {
    const a = assertion(state);
    expect((await verifyAssertion(a, state, valid)).ok).toBe(true);
    expect(await verifyAssertion(a, state, valid)).toEqual({ ok: false, error: "replayed_nonce" });
  });
  it("rejects state mismatch (login CSRF), wrong return_to, spoofed claimed_id, wrong endpoint, unsigned fields, stale nonce, cancel", async () => {
    const cases: [Record<string, string>, string, string?][] = [
      [{}, "bad_state", "other-state"],
      [{ "openid.return_to": `https://evil.example/api/auth/steam/callback?state=${state}` }, "bad_return_to"],
      [{ "openid.claimed_id": `https://evil.example/openid/id/${ID}`, "openid.identity": `https://evil.example/openid/id/${ID}` }, "bad_claimed_id"],
      [{ "openid.claimed_id": `https://steamcommunity.com/openid/id/${ID}/../x` }, "bad_claimed_id"],
      [{ "openid.identity": `https://steamcommunity.com/openid/id/${sid(2)}` }, "bad_claimed_id"],
      [{ "openid.op_endpoint": "https://evil.example/openid/login" }, "bad_endpoint"],
      [{ "openid.signed": "signed,op_endpoint,return_to,response_nonce,assoc_handle" }, "unsigned_field"],
      [{ "openid.response_nonce": "2020-01-01T00:00:00Zold" }, "stale_nonce"],
      [{ "openid.mode": "cancel" }, "cancelled"],
    ];
    for (const [over, error, st] of cases) expect(await verifyAssertion(assertion(state, over), st ?? state, valid), error).toEqual({ ok: false, error });
  });
  it("first sign-in creates a USER; only OWNER_STEAM_ID bootstraps the owner", async () => {
    const owner = await upsertUserFromSteam(process.env.OWNER_STEAM_ID!);
    expect(owner.role).toBe("OWNER");
    const normal = await upsertUserFromSteam(sid(33));
    expect(normal.role).toBe("USER");
    await db.user.deleteMany({ where: { steamId: { in: [sid(33), process.env.OWNER_STEAM_ID!] }, orders: { none: {} } } }).catch(() => {});
  });
});

describe("job queue", () => {
  it("reserves the initial release scan for its own worker and permits delayed recovery", async () => {
    const other = await enqueue("seo.indexnow", {}, {
      idempotencyKey: "discovery:site:" + TAG, runAt: new Date(Date.now() - 30_000),
    });
    const regular = await enqueue("seo.indexnow", {}, {
      idempotencyKey: "sched:seo.indexnow:" + TAG, runAt: new Date(Date.now() - 20_000),
    });
    const own = await enqueue("seo.indexnow", {}, {
      idempotencyKey: "discovery:site:" + env.commit, runAt: new Date(Date.now() - 25_000),
    });
    const ids = [other!.id, regular!.id, own!.id];
    const seen: string[] = [];
    const handlers = { "seo.indexnow": async (_: unknown, job: { id: string }) => { seen.push(job.id); } };
    try {
      for (let i = 0; i < 50 && !seen.includes(regular!.id); i++) await runOne(handlers);
      expect(seen).toContain(regular!.id);
      expect(seen).toContain(own!.id);
      expect(seen).not.toContain(other!.id);
      await db.job.update({ where: { id: other!.id }, data: { runAt: new Date(Date.now() - 360_000) } });
      for (let i = 0; i < 50 && !seen.includes(other!.id); i++) await runOne(handlers);
      expect(seen).toContain(other!.id);
    } finally {
      await db.job.deleteMany({ where: { id: { in: ids } } });
    }
  });


  it("runs a job once, honours idempotency keys, retries with backoff and dead-letters", async () => {
    const type = `test.${TAG}.ok`, bad = `test.${TAG}.bad`;
    let ran = 0;
    expect(await enqueue(type, { a: 1 }, { idempotencyKey: `${TAG}:k1` })).not.toBeNull();
    expect(await enqueue(type, { a: 1 }, { idempotencyKey: `${TAG}:k1` })).toBeNull();
    const handlers = { [type]: async () => { ran++; return { done: true }; }, [bad]: async () => { throw new Error("boom token=abc"); } };
    // Drain anything due (other suites' leftovers have no handler and just fail harmlessly).
    for (let i = 0; i < 50 && (await db.job.count({ where: { type, status: "QUEUED" } })) > 0; i++) await runOne(handlers);
    expect(ran).toBe(1);
    expect((await db.job.findFirstOrThrow({ where: { type } })).status).toBe("DONE");

    const j = await enqueue(bad, {}, { maxAttempts: 2 });
    for (let i = 0; i < 50 && (await db.job.findUniqueOrThrow({ where: { id: j!.id } })).attempts < 1; i++) await runOne(handlers);
    let row = await db.job.findUniqueOrThrow({ where: { id: j!.id } });
    expect(row.status).toBe("QUEUED");
    expect(row.runAt.getTime()).toBeGreaterThan(Date.now() + 20_000); // backoff
    await db.job.update({ where: { id: j!.id }, data: { runAt: new Date(Date.now() - 1000) } });
    for (let i = 0; i < 50 && (await db.job.findUniqueOrThrow({ where: { id: j!.id } })).attempts < 2; i++) await runOne(handlers);
    row = await db.job.findUniqueOrThrow({ where: { id: j!.id } });
    expect(row.status).toBe("DEAD");
    expect(row.lastError).toContain("boom");
  });
});

describe("platform guards", () => {
  it("rate limiter blocks after the limit and is atomic under concurrency", async () => {
    const key = `test:${TAG}:rl`;
    const rs = await Promise.all(Array.from({ length: 12 }, () => rateLimit(key, 5, 60)));
    expect(rs.filter((r) => r.ok).length).toBe(5);
  });
  it("audit log is append-only at the database level", async () => {
    await audit({ action: `test.${TAG}`, subjectType: "Test", subjectId: TAG, reason: "immutability test" });
    const row = await db.auditLog.findFirstOrThrow({ where: { action: `test.${TAG}` } });
    await expect(db.auditLog.update({ where: { id: row.id }, data: { action: "tampered" } })).rejects.toThrow();
    await expect(db.auditLog.delete({ where: { id: row.id } })).rejects.toThrow();
    expect((await db.auditLog.findUniqueOrThrow({ where: { id: row.id } })).action).toBe(`test.${TAG}`);
  });
  it("ban change detection only fires on real changes", () => {
    const b = (vac: number, game: number) => ({ numberOfVacBans: vac, numberOfGameBans: game, communityBanned: false, vacBanned: vac > 0, daysSinceLastBan: 0, economyBan: "none" }) as never;
    expect(diffBans(banFingerprint(b(0, 0)), banFingerprint(b(0, 0)))).toBeNull();
    expect(diffBans(banFingerprint(b(0, 0)), banFingerprint(b(1, 0)))).toBeTruthy();
  });
});
