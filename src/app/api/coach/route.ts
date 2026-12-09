import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { db } from "@/lib/db";
import { askCoach, coachDataCounts, coachStatus, KINDS, MAX_QUESTION_CHARS } from "@/lib/coach";
import { MAPS } from "@/lib/match-review";

const S = z.object({ kind: z.enum(KINDS).default("question"), question: z.string().max(MAX_QUESTION_CHARS * 2).default(""), map: z.enum(MAPS).optional() });

export const GET = route(async () => {
  const { user } = await requireUser();
  const [status, history, data] = await Promise.all([
    coachStatus(user.id),
    db.coachMessage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, question: true, answer: true, createdAt: true, cached: true } }),
    coachDataCounts(user.id),
  ]);
  return json({ status, history, data });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  // Burst guard on top of the daily limit: stops rapid-fire requests, including cached ones.
  const rl = await rateLimit(`coach:${user.id}`, 6, 60);
  if (!rl.ok) throw new HttpError(429, "Slow down a little: please wait a minute.", "rate_limited");
  const b = await body(req, S);
  return json(await askCoach(user, b.kind, b.question, { map: b.map }), 201);
});

/** Delete the caller's whole coach history. */
export const DELETE = route(async () => {
  const { user } = await requireUser();
  const r = await db.coachMessage.deleteMany({ where: { userId: user.id } });
  return json({ deleted: r.count });
});
