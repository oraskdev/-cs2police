import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { db } from "@/lib/db";
import { getAuth } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";

const S = z.object({
  subjectType: z.enum(["case_misuse", "harassment", "content", "impersonation", "other"]),
  subjectRef: z.string().max(200).optional(),
  message: z.string().min(20).max(4000),
  contactEmail: z.email().max(200).optional().or(z.literal("")),
});

export const POST = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`abuse:${ipHash(ip)}`, 5, 3600);
  if (!rl.ok) return fail(429, "Too many reports from this connection. Please try again later.");
  const b = await body(req, S);
  const a = await getAuth();
  const r = await db.abuseReport.create({ data: { reporterUserId: a?.user.id, contactEmail: b.contactEmail || null, subjectType: b.subjectType, subjectRef: b.subjectRef || null, message: b.message } });
  return json({ ok: true, reference: r.id.slice(-8).toUpperCase() }, 201);
});
