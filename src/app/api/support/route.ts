import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { db } from "@/lib/db";
import { getAuth } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash, publicId } from "@/lib/crypto";

const S = z.object({
  category: z.enum(["general", "account", "appeal", "payment", "refund", "privacy", "security", "press", "partnership", "bug", "feedback"]),
  subject: z.string().min(4).max(150),
  message: z.string().min(20).max(5000),
  email: z.email().max(200).optional().or(z.literal("")),
});

export const POST = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`support:${ipHash(ip)}`, 5, 3600);
  if (!rl.ok) return fail(429, "Too many messages from this connection. Please try again later.");
  const b = await body(req, S);
  const a = await getAuth();
  if (!a && !b.email) return fail(400, "Add an email address or sign in so we can reply.");
  const t = await db.ticket.create({
    data: { publicId: publicId("T", 8), userId: a?.user.id, email: b.email || a?.user.email || null, category: b.category, subject: b.subject, messages: { create: { authorId: a?.user.id, body: b.message } } },
  });
  return json({ ok: true, reference: t.publicId }, 201);
});

export const GET = route(async () => {
  const a = await getAuth();
  if (!a) return json({ tickets: [] });
  const tickets = await db.ticket.findMany({ where: { userId: a.user.id }, orderBy: { updatedAt: "desc" }, take: 50, include: { messages: { orderBy: { createdAt: "asc" } } } });
  return json({ tickets: tickets.map((t) => ({ reference: t.publicId, subject: t.subject, status: t.status, category: t.category, updatedAt: t.updatedAt, messages: t.messages.map((m) => ({ fromStaff: m.fromStaff, body: m.body, createdAt: m.createdAt })) })) });
});
