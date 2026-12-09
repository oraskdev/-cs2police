import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/ratelimit";
import { pushConfigured } from "@/lib/notify/prefs";
import { SUBSCRIPTION_INPUT, subscribePush, unsubscribePush } from "@/lib/notify/push";

/** Public: whether browser push is available, and the VAPID public key (not a secret) the browser subscribes with. */
export const GET = route(async () => json({ available: pushConfigured(), publicKey: pushConfigured() ? env.vapidPublicKey : null }));

/** Stores this browser's push subscription for the signed-in user. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  if (!(await rateLimit(`push-sub:${user.id}`, 20, 3600)).ok) throw new HttpError(429, "Too many requests. Try again later.", "rate_limited");
  const sub = await body(req, SUBSCRIPTION_INPUT);
  const r = await subscribePush(user.id, sub, req.headers.get("user-agent"));
  return json({ ok: true, id: r.id }, 201);
});

/** Removes this browser's subscription (or, without an endpoint, all of the user's own subscriptions). */
export const DELETE = route(async (req) => {
  const { user } = await requireUser();
  const { endpoint } = await body(req, z.object({ endpoint: z.string().max(800).optional() }).strict());
  return json({ removed: await unsubscribePush(user.id, endpoint) });
});
