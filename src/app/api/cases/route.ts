import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { createCase, REPORT_REASONS, viewCase } from "@/lib/cases";
import { db } from "@/lib/db";

const S = z.object({
  targetSteamId: z.string().regex(/^\d{17}$/),
  reason: z.enum(Object.keys(REPORT_REASONS) as [keyof typeof REPORT_REASONS, ...(keyof typeof REPORT_REASONS)[]]),
  matchContext: z.string().max(600).optional(),
  evidence: z.string().max(4000).optional(),
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  const r = await createCase(user, b);
  return json({ case: viewCase(r.case), deduplicated: r.deduplicated }, r.deduplicated ? 200 : 201);
});

export const GET = route(async () => {
  const { user } = await requireUser();
  const cases = await db.case.findMany({ where: { reporterId: user.id, removedAt: null }, orderBy: { createdAt: "desc" }, take: 200 });
  return json({ cases: cases.map(viewCase) });
});
