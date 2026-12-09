/**
 * Price alert evaluation. Runs after each successful price refresh (and on a schedule as a safety net) against the
 * cached prices and the daily snapshots only: it never calls a price provider.
 *
 * - "below" / "wishlist": fires when the reference price is at or below the threshold.
 * - "above": fires when it is at or above the threshold.
 * - "change": compares the current price with the snapshot from 1 day ("24h") or 7 days ("7d") ago.
 * Once per crossing: an alert that fired is disarmed and re-arms only when its condition is false again. On top of
 * that a cooldown stops an item that hovers around the threshold from firing more than once per COOLDOWN.
 */
import type { PriceAlert } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { hmac, safeEqual } from "../crypto";
import { priceStatus, pricesFor } from "../prices";
import { addDays, pricesOnDay, utcDay } from "./history";
import { pctChange } from "./fees";

export const ALERT_COOLDOWN_MS = 12 * 3600_000;
/** Safety valve: no user gets more than this many alert notifications from one evaluation run. */
export const MAX_FIRES_PER_USER_RUN = 10;

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function unsubscribeToken(alertId: string): string {
  return hmac(alertId, "price-alert-unsubscribe").slice(0, 40);
}
export function checkUnsubscribeToken(alertId: string, token: string): boolean {
  return typeof token === "string" && token.length === 40 && safeEqual(unsubscribeToken(alertId), token);
}
export const unsubscribeUrl = (alertId: string) => `${env.origin}/skins/portfolio/unsubscribe?a=${encodeURIComponent(alertId)}&t=${unsubscribeToken(alertId)}`;

export type Evaluation = { condition: boolean | null; value: number | null; detail: string };

/** Pure: is the alert's condition true for this price (and past price for % alerts)? null = cannot tell. */
export function evaluate(a: Pick<PriceAlert, "kind" | "thresholdUsdCents" | "pct" | "direction" | "window">, price: number | null, past: number | null): Evaluation {
  if (price === null) return { condition: null, value: null, detail: "no current price" };
  switch (a.kind) {
    case "below":
    case "wishlist":
      return a.thresholdUsdCents === null ? { condition: null, value: price, detail: "no threshold" } : { condition: price <= a.thresholdUsdCents, value: price, detail: `${usd(price)} vs target ${usd(a.thresholdUsdCents)}` };
    case "above":
      return a.thresholdUsdCents === null ? { condition: null, value: price, detail: "no threshold" } : { condition: price >= a.thresholdUsdCents, value: price, detail: `${usd(price)} vs ${usd(a.thresholdUsdCents)}` };
    case "change": {
      const ch = past === null ? null : pctChange(past, price);
      if (ch === null || a.pct === null) return { condition: null, value: price, detail: "no earlier price recorded" };
      const hit = a.direction === "up" ? ch >= a.pct : a.direction === "down" ? ch <= -a.pct : Math.abs(ch) >= a.pct;
      return { condition: hit, value: price, detail: `${ch >= 0 ? "+" : ""}${ch.toFixed(1)}% over ${a.window === "7d" ? "7 days" : "24 hours"} (${usd(past!)} → ${usd(price)})` };
    }
  }
  return { condition: null, value: price, detail: "unknown alert type" };
}

/** Pure: the next state of an alert. */
export function decide(a: Pick<PriceAlert, "armed" | "lastFiredAt">, condition: boolean | null, now: number): { fire: boolean; armed: boolean } {
  if (condition === null) return { fire: false, armed: a.armed };
  if (!condition) return { fire: false, armed: true };
  const cooled = !a.lastFiredAt || now - a.lastFiredAt.getTime() >= ALERT_COOLDOWN_MS;
  if (a.armed && cooled) return { fire: true, armed: false };
  return { fire: false, armed: a.armed };
}

function message(a: PriceAlert, e: Evaluation): { subject: string; body: string } {
  const what = a.kind === "wishlist" ? "reached your wishlist target" : a.kind === "below" ? "fell to or below your alert price" : a.kind === "above" ? "rose to or above your alert price" : "moved by your alert percentage";
  return {
    subject: `Price alert: ${a.marketHashName} ${what}`.slice(0, 180),
    body: [
      `${a.marketHashName} ${what}: ${e.detail}.`,
      "The price is the Skinport reference price in USD (suggested price, or the lowest listing when there is none) from our cached price list. It is an estimate, not an offer, and prices can change at any moment. We never guarantee prices or profits.",
      "This alert will not fire again until the price moves back across your threshold.",
      `Manage your alerts: ${env.origin}/skins/portfolio#alerts`,
      ...(a.email ? [`Stop emails for this alert: ${unsubscribeUrl(a.id)}`] : []),
    ].join("\n\n"),
  };
}

export type AlertRun = { skipped: string } | { checked: number; fired: number; rearmed: number; noPrice: number };

export async function evaluateAlerts(now = new Date()): Promise<AlertRun> {
  const ps = await priceStatus(now.getTime());
  if (!ps.asOf || ps.stale) return { skipped: "cached prices are missing or stale; alerts are not evaluated against old data" };
  const alerts = await db.priceAlert.findMany({ where: { active: true }, include: { user: { select: { id: true, email: true, emailVerifiedAt: true, state: true } } }, orderBy: { createdAt: "asc" } });
  if (!alerts.length) return { checked: 0, fired: 0, rearmed: 0, noPrice: 0 };
  const names = [...new Set(alerts.map((a) => a.marketHashName))];
  const today = utcDay(now);
  const changeNames = (w: string) => [...new Set(alerts.filter((a) => a.kind === "change" && a.window === w).map((a) => a.marketHashName))];
  const [current, day1, day7] = await Promise.all([pricesFor(names), pricesOnDay(changeNames("24h"), addDays(today, -1)), pricesOnDay(changeNames("7d"), addDays(today, -7))]);
  const firedPerUser = new Map<string, number>();
  let fired = 0, rearmed = 0, noPrice = 0;
  for (const a of alerts) {
    if (a.user.state === "DELETED") continue;
    const price = current.get(a.marketHashName)?.cents ?? null;
    const past = a.kind === "change" ? (a.window === "7d" ? day7 : day1).get(a.marketHashName) ?? null : null;
    const e = evaluate(a, price, past);
    if (e.condition === null) noPrice++;
    let d = decide(a, e.condition, now.getTime());
    if (d.fire && (firedPerUser.get(a.userId) ?? 0) >= MAX_FIRES_PER_USER_RUN) d = { fire: false, armed: a.armed };
    if (d.fire) {
      firedPerUser.set(a.userId, (firedPerUser.get(a.userId) ?? 0) + 1);
      const m = message(a, e);
      const email = a.email && !!a.user.email && !!a.user.emailVerifiedAt;
      await db.notification.create({ data: { userId: a.userId, type: "price_alert", channel: email ? "email" : "inapp", status: email ? "PENDING" : "SENT", sentAt: email ? null : now, subject: m.subject, body: m.body } });
      fired++;
    } else if (d.armed && !a.armed) rearmed++;
    await db.priceAlert.update({ where: { id: a.id }, data: { armed: d.armed, lastCheckedAt: now, lastValueCents: e.value, ...(d.fire ? { lastFiredAt: now } : {}) } });
  }
  return { checked: alerts.length, fired, rearmed, noPrice };
}
