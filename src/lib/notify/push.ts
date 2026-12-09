import { generateRequestDetails } from "web-push";
import { z } from "zod";
import { db } from "../db";
import { env } from "../env";
import { HttpError } from "../session";
import { providerFetch } from "../usage";
import { pushConfigured } from "./prefs";

/**
 * Web Push (RFC 8030 + VAPID RFC 8292, payload encryption RFC 8291). `web-push` builds and encrypts the request;
 * we send it ourselves through providerFetch so it is counted and circuit-broken like every other provider call.
 * Subscriptions the push service reports as gone (404/410) are deleted at once.
 */

export const MAX_SUBSCRIPTIONS_PER_USER = 10;
/** Consecutive non-404/410 failures after which a subscription is dropped. */
export const MAX_FAILURES = 5;

/** Push services we accept endpoints from: https only, no credentials, no internal hosts. */
export const SUBSCRIPTION_INPUT = z.object({
  endpoint: z.string().url().max(800).refine((u) => {
    try {
      const x = new URL(u);
      return x.protocol === "https:" && !x.username && !x.password && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(x.hostname) && x.hostname.includes(".");
    } catch { return false; }
  }, "must be an https push service URL"),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}={0,2}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}={0,2}$/) }).strict(),
}).strict();
export type SubscriptionInput = z.infer<typeof SUBSCRIPTION_INPUT>;

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** Only same-site relative paths may be opened from a notification click. */
export function safePushUrl(url: string | undefined): string {
  return url && /^\/(?!\/)[A-Za-z0-9/_\-.?=&%]*$/.test(url) ? url : "/dashboard?tab=notifications";
}

export function pushBody(p: PushPayload): string {
  return JSON.stringify({ title: p.title.slice(0, 80), body: p.body.slice(0, 240), url: safePushUrl(p.url), tag: p.tag?.slice(0, 64) });
}

type Details = { endpoint: string; method: string; headers: Record<string, string | number>; body: Buffer | null };
/** Replaceable for tests. */
export const pushTransport = {
  async send(d: Details): Promise<number> {
    const res = await providerFetch("webpush", d.endpoint, {
      method: d.method,
      headers: Object.fromEntries(Object.entries(d.headers).map(([k, v]) => [k, String(v)])),
      body: d.body ? new Uint8Array(d.body) : undefined,
    }, { retries: 1, timeoutMs: 10_000 });
    return res.status;
  },
};

export async function subscribePush(userId: string, input: SubscriptionInput, userAgent: string | null): Promise<{ id: string }> {
  if (!pushConfigured()) throw new HttpError(503, "Browser push is not available on this server.", "push_unavailable");
  const s = SUBSCRIPTION_INPUT.parse(input);
  const existing = await db.pushSubscription.findUnique({ where: { endpoint: s.endpoint } });
  // One endpoint belongs to one browser profile; if another account signs in there, the subscription moves with it.
  if (existing) {
    const row = await db.pushSubscription.update({ where: { id: existing.id }, data: { userId, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent: userAgent?.slice(0, 200) ?? null, failures: 0 } });
    return { id: row.id };
  }
  const n = await db.pushSubscription.count({ where: { userId } });
  if (n >= MAX_SUBSCRIPTIONS_PER_USER) {
    const oldest = await db.pushSubscription.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } });
    if (oldest) await db.pushSubscription.delete({ where: { id: oldest.id } });
  }
  const row = await db.pushSubscription.create({ data: { userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent: userAgent?.slice(0, 200) ?? null } });
  return { id: row.id };
}

/** Object-level check: only the owner's own subscription with that endpoint is removed. */
export async function unsubscribePush(userId: string, endpoint?: string): Promise<number> {
  const r = await db.pushSubscription.deleteMany({ where: { userId, ...(endpoint ? { endpoint } : {}) } });
  return r.count;
}

export type PushResult = { sent: number; removed: number; failed: number };

/** Sends one payload to every subscription of the user. Never throws. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<PushResult> {
  const out: PushResult = { sent: 0, removed: 0, failed: 0 };
  if (!pushConfigured()) return out;
  const subs = await db.pushSubscription.findMany({ where: { userId }, take: MAX_SUBSCRIPTIONS_PER_USER });
  const body = pushBody(payload);
  for (const s of subs) {
    let status: number;
    try {
      const d = generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        vapidDetails: { subject: env.vapidSubject!, publicKey: env.vapidPublicKey!, privateKey: env.vapidPrivateKey! },
        TTL: 6 * 3600,
        urgency: "normal",
        ...(payload.tag ? { topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined } : {}),
      });
      status = await pushTransport.send(d as Details);
    } catch {
      status = 0;
    }
    if (status === 404 || status === 410) {
      await db.pushSubscription.deleteMany({ where: { id: s.id } });
      out.removed++;
    } else if (status >= 200 && status < 300) {
      await db.pushSubscription.updateMany({ where: { id: s.id }, data: { failures: 0, lastSuccessAt: new Date() } });
      out.sent++;
    } else {
      out.failed++;
      if (s.failures + 1 >= MAX_FAILURES) { await db.pushSubscription.deleteMany({ where: { id: s.id } }); out.removed++; }
      else await db.pushSubscription.updateMany({ where: { id: s.id }, data: { failures: { increment: 1 } } });
    }
  }
  return out;
}
