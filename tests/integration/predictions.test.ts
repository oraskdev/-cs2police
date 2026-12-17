import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { allowance, personal, unlock } from "@/lib/predictions/access";
import { enabled, salesEnabled, parseFixtures, validateForecast, type Fixture } from "@/lib/predictions/guessfc";
import { requestCode, verifyCode } from "@/lib/email-login";
import { grantPredictions, revokePremium } from "@/lib/admin/users";
import { PASS, ULTIMATE, passPeriod, utcStart } from "@/lib/predictions/plan";
import { handleIpn, predictionOrder, fulfil } from "@/lib/payments/orders";
import { signIpn } from "@/lib/payments/nowpayments";
import { LOCALES } from "@/i18n/config";
import { predictionText } from "@/i18n/predictions";
import { hasPage } from "@/i18n/content";
import type { User } from "@prisma/client";

const ids = [212612171, 212612172, 212612173];
let user: User;
const now = new Date();
const fixture: Fixture = {
  matchId: ids[0],
  format: "Bo3",
  competition: "Test",
  teams: [
    { id: "t31", name: "Red" },
    { id: "t32", name: "Blue" },
  ],
  beginAt: new Date(+now + 3600000).toISOString(),
  status: "upcoming" as const,
};
const game = { slug: "cs2" };
const forecast = {
  ...fixture,
  version: "v1",
  game,
  probabilities: { teamA: 62, teamB: 38, draw: 0 },
  mapChance: { teamA: 60, teamB: 40 },
  disclaimer: "Test",
  keyFactors: ["Sample"],
  predictedScore: { teamA: 2, teamB: 1, label: "2-1" },
  confidenceScore: 51,
  confidence: "Lean",
  insights: {
    sides: [{ name: "Red", rank: 4, rating: 1540, mapRecord: "14-8", winRate10: 60 },
            { name: "Blue", rank: 8, rating: 1480, mapRecord: "10-9", winRate10: 40 }],
    headToHead: { played: 3, winsA: 1, winsB: 2 },
    chances: { sweepA: 36, sweepB: 16, decider: 48, upset: 38 },
    paths: ["One", "Two"],
    commonOpponents: [{ name: "Green", teamA: "W 2-1", teamB: "L 0-2" }],
  },
  scorelines: [{ teamA: 2, teamB: 1, pct: 24 }],
};
let sentCode = "";
const api = vi.fn(async (url: string, options?: RequestInit) => {
  if (url === "https://api.resend.com/emails") {
    sentCode = JSON.parse(String(options?.body)).text.split("\n\n")[2];
    return Response.json({ id: "synthetic" });
  }
  if (url.includes("/min-amount?")) return Response.json({ min_amount: 1, fiat_equivalent: 2 });
  if (url.endsWith("/invoice")) {
    const body = JSON.parse(String(options?.body));
    return Response.json({ id: String(body.price_amount), invoice_url: "https://nowpayments.io/payment/test" });
  }
  if (url.endsWith("fixtures?game=cs2"))
    return Response.json({ game, matches: ids.map((matchId) => ({ ...fixture, matchId })) });
  const matchId = Number(url.split("/").pop());
  return matchId === ids[2]
    ? new Response("Missing data", { status: 404 })
    : Response.json({ ...forecast, matchId });
});
beforeAll(async () => {
  user = await db.user.create({ data: { steamId: "76561198061543218", personaName: "Prediction fixture" } });
  vi.stubGlobal("fetch", api);
  vi.stubEnv("GUESSFC_ENABLED", "false");
  vi.stubEnv("GUESSFC_SALES_ENABLED", "false");

  vi.stubEnv("GUESSFC_API_KEY", "test-only");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  if (!user) return;

  await db.paymentEvent.deleteMany({ where: { order: { userId: user.id } } });
  await db.order.deleteMany({ where: { userId: user.id } });
  await db.user.delete({ where: { id: user.id } });
});
it("covers every locale with all forecast controls", () => {
  for (const l of LOCALES) {
    expect(Object.keys(predictionText[l])).toEqual(Object.keys(predictionText.en));
    expect(Object.values(predictionText[l]).every((v) => v.trim().length > 0)).toBe(true);
    if (l !== "en") expect(hasPage(l, "/cs2-predictions")).toBe(true);
  }
});
it("clamps short months in UTC and preserves early renewal time", () => {
  const jan = new Date("2028-01-31T23:59:59Z");
  expect(passPeriod(jan).expiresAt.toISOString()).toBe("2028-02-29T23:59:59.000Z");
  expect(passPeriod(new Date(0), jan).startsAt).toEqual(jan);
  expect(utcStart(jan).toISOString()).toBe("2028-01-31T00:00:00.000Z");
});
it("rejects a wrong match, reversed teams, other games and impossible probabilities", () => {
  for (const patch of [
    { matchId: 42 },
    { teams: [...fixture.teams].reverse() },
    { game: { slug: "dota-2" } },
    { probabilities: { teamA: 110, teamB: -10 } },
    { status: "live" },
  ])
    expect(() => validateForecast({ ...forecast, ...patch }, fixture, now)).toThrow();
});
it("keeps checkout and requests off until configured, and no charge on failure", async () => {
  expect(enabled()).toBe(false);
  await expect(unlock(user.id, ids[0], "de")).rejects.toMatchObject({ status: 503 });
  vi.stubEnv("GUESSFC_ENABLED", "true");
  expect(salesEnabled()).toBe(false);
  await expect(predictionOrder(user)).rejects.toMatchObject({ status: 403 });
  expect(await db.order.count({ where: { userId: user.id } })).toBe(0);

  await expect(unlock(user.id, ids[2], "de")).rejects.toMatchObject({ status: 409 });
  expect((await personal(user.id)).remaining).toBe(1);
});
it("concurrent free opens consume one slot, hide premium fields, allow rereads and reset tomorrow", async () => {
  const runs = await Promise.allSettled(ids.slice(0, 2).map((i) => unlock(user.id, i, "de")));
  expect(runs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const data = await personal(user.id);
  expect(data.remaining).toBe(0);
  expect(data.history[0]).toMatchObject({ perMap: null, factors: [], scorelines: [] });
  expect(data.history[0]).toMatchObject({
    predictedScore: {teamA:2,teamB:1}, confidenceScore:51, sides: forecast.insights.sides,
    headToHead:forecast.insights.headToHead, commonOpponents:forecast.insights.commonOpponents,
    paths:[], chances:null,
  });
  const calls = api.mock.calls.length;
  await unlock(user.id, data.history[0].matchId, "de");
  expect(api).toHaveBeenCalledTimes(calls);
  expect((await allowance(db, user.id, new Date(+now + 86400000))).remaining).toBe(1);
});
it("checks provider payment, grants one month once, extends on renewal and revokes refunds", async () => {
  const create = () =>
    db.order.create({
      data: { publicId: crypto.randomUUID(), userId: user.id, product: PASS, priceUsdCents: 2999 },
    });
  const order = await create();
  const pay = {
    payment_id: 324,
    order_id: order.publicId,
    payment_status: "finished",
    pay_currency: "btc",
    price_currency: "usd",
    price_amount: 29.99,
    pay_amount: 1,
    actually_paid: 1,
  };
  const ipn = (p: typeof pay) => handleIpn(p, signIpn(p, "test-ipn-secret"), async () => p);
  await ipn({ ...pay, actually_paid: 0.1 });
  expect((await personal(user.id)).premium).toBe(false);
  await ipn(pay);
  await ipn(pay);
  const first = await personal(user.id);
  expect(first).toMatchObject({ limit: 20, remaining: 19, premium: true });
  await unlock(
    user.id,
    ids.find((i) => i !== first.history[0].matchId)!,
    "de",
  );
  expect((await personal(user.id)).history[0]).toMatchObject({
    factors:["Sample"], paths:forecast.insights.paths, chances:forecast.insights.chances, perMap:60,
  });
  const second = await create();
  await Promise.all([fulfil(second.id), fulfil(second.id)]);
  expect((await personal(user.id)).expiresAt).toEqual(
    passPeriod(new Date(first.expiresAt!)).expiresAt.toISOString(),
  );
  expect(await db.entitlement.count({ where: { userId: user.id } })).toBe(2);
  await ipn({ ...pay, payment_status: "refunded" });
  expect((await personal(user.id)).premium).toBe(false);
});
it("uses separate server prices and does not reuse an invoice across tiers", async () => {
  vi.stubEnv("NOWPAYMENTS_API_KEY", "test-only");
  vi.stubEnv("GUESSFC_SALES_ENABLED", "true");
  const premium = await predictionOrder(user, PASS);
  const ultimate = await predictionOrder(user, ULTIMATE);
  expect(premium).toMatchObject({ product: PASS, providerInvoiceId: "29.99", priceUsdCents: 2999 });
  expect(ultimate).toMatchObject({ product: ULTIMATE, providerInvoiceId: "49.99", priceUsdCents: 4999 });
  expect((await predictionOrder(user, ULTIMATE)).id).toBe(ultimate.id);
  await db.entitlement.deleteMany({ where: { userId: user.id } });
  await db.predictionRead.createMany({
    data: Array.from({ length: 22 }, (_, i) => ({ userId: user.id, matchId: "sim" + i, forecast: {} })),
  });
  const p = {
    payment_id: 617,
    order_id: ultimate.publicId,
    invoice_id: ultimate.providerInvoiceId,
    payment_status: "finished",
    pay_currency: "btc",
    price_currency: "usd",
    price_amount: 49.99,
    pay_amount: 1,
    actually_paid: 1,
  };
  await handleIpn(p, signIpn(p, "test-ipn-secret"), async () => p);
  expect(await allowance(db, user.id, new Date())).toMatchObject({
    unlimited: true,
    remaining: null,
    limit: null,
  });
  await fulfil(premium.id);
  const a = await allowance(db, user.id, new Date());
  expect(a.upcoming[0]).toMatchObject({ plan: "Premium", start: a.expiresAt });
  expect((await allowance(db, user.id, new Date(a.expiresAt!))).limit).toBe(20);
});
it("binds codes to browser and email, consumes once, keeps Steam accounts separate and grants audited passes", async () => {
  vi.stubEnv("RESEND_API_KEY", "test-only");
  const address = crypto.randomUUID() + "@example.test";
  await db.user.update({ where: { id: user.id }, data: { email: address, emailVerifiedAt: new Date() } });
  const ip = crypto.randomUUID();
  const nonce = await requestCode(address, ip, "ar");
  expect(sentCode).toMatch(/^\d{8}$/);
  await expect(verifyCode(address, "invalid", sentCode)).rejects.toMatchObject({ status: 401 });
  await expect(verifyCode("other@example.test", nonce, sentCode)).rejects.toMatchObject({ status: 401 });
  const member = await verifyCode(address, nonce, sentCode);
  expect(member.id).not.toBe(user.id);
  expect(member.steamId.startsWith("email:")).toBe(true);
  try {
    await expect(verifyCode(address, nonce, sentCode)).rejects.toMatchObject({ status: 401 });
    const second = await requestCode(address, ip, "en");
    expect((await verifyCode(address, second, sentCode)).id).toBe(member.id);
    const third = await requestCode(address, ip, "en");
    for (let i = 0; i < 5; i++)
      await expect(verifyCode(address, third, "bad")).rejects.toMatchObject({ status: 401 });
    await expect(verifyCode(address, third, sentCode)).rejects.toMatchObject({ status: 401 });
    const admin = { id: user.id, role: "OWNER" as const };
    await expect(
      grantPredictions({ ...admin, role: "USER" }, member.id, "ultimate", 365, "invalid"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(grantPredictions(admin, member.id, "ultimate", 31, "invalid")).rejects.toMatchObject({
      status: 400,
    });
    for (const days of [1, 7, 30, 365]) {
      const plan = days % 2 === 0 ? "premium" : "ultimate";
      const result = await grantPredictions(admin, member.id, plan, days, "Synthetic grant");
      expect(Date.parse(result.expiresAt) - Date.parse(result.startsAt)).toBe(days * 86400000);
      expect((await personal(member.id)).unlimited).toBe(plan === "ultimate");
      expect((await allowance(db, member.id, new Date(result.expiresAt))).limit).toBe(1);
      await revokePremium(admin, member.id, result.entitlementId, "End test");
      expect((await personal(member.id)).premium).toBe(false);
    }
    expect(await db.auditLog.count({ where: { subjectId: member.id, action: "entitlement.grant" } })).toBe(4);
  } finally {
    await db.user.delete({ where: { id: member.id } });
  }
});

it("rejects football fixtures in mixed responses, even when the envelope says CS2", () => {
  const football = { ...fixture, matchId: 555, game: {slug: "football"} };
  expect(() => parseFixtures({game:football.game, matches:[fixture]})).toThrow();
  expect(parseFixtures({game, matches:[football, {...fixture, sport:"soccer"},fixture]})).toEqual([fixture]);
  expect(() => validateForecast({...forecast, sport:"football"}, fixture, now)).toThrow();
});
it("handles older and partial feeds without inventing results or reversing teams", () => {
  const legacy = validateForecast({...forecast, insights:undefined, confidenceScore:undefined}, fixture, now);
  expect(legacy).toMatchObject({ confidenceScore:null, sides:null, chances:null, paths:[] });
  const partial = validateForecast({...forecast, format:"Bo1", insights:{
    ...forecast.insights, sides:[...forecast.insights.sides].reverse(),
    headToHead:{played:0,winsA:0,winsB:0}
  }}, fixture, now);
  expect(partial).toMatchObject({ sides:null,headToHead:null,chances:null,confidenceScore:51 });
});
