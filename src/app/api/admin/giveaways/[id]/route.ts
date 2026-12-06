import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { SETTINGS_SCHEMA, updateGiveaway } from "@/lib/giveaway";
import { actorOf, refreshPublic } from "../shared";

// The settings form sends every field as text: numbers are coerced and empty text means "leave unchanged".
const S = z.object({
  title: z.string().optional(), prizeText: z.string().optional(), winnersCount: z.union([z.number(), z.string()]).optional(),
  startsAt: z.string().optional(), endsAt: z.string().optional(), status: z.string().optional(),
  bonusNameTag: z.string().optional(), bonusTickets: z.union([z.number(), z.string()]).optional(),
  rulesExtra: z.string().nullable().optional(), clearRulesExtra: z.boolean().optional(), reason: z.string().max(500).optional(),
});

export const PATCH = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { reason, clearRulesExtra, ...b } = await body(req, S);
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) {
    if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) continue;
    patch[k] = k === "winnersCount" || k === "bonusTickets" ? Number(v) : v;
  }
  if (clearRulesExtra) patch.rulesExtra = null;
  const parsed = SETTINGS_SCHEMA.safeParse(patch);
  if (!parsed.success) return fail(400, parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  const g = await updateGiveaway(await actorOf(auth), params.id, parsed.data, reason ?? "");
  refreshPublic();
  return json({ id: g.id, status: g.status });
});
