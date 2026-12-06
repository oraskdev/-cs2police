import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json, toCsv } from "@/lib/http";
import { EXPORT_COLUMNS, exportEntries } from "@/lib/giveaway";
import { actorOf } from "../../shared";

const S = z.object({
  reason: z.string().max(500).optional(), q: z.string().max(100).optional(),
  bonus: z.enum(["yes", "no"]).optional(), state: z.enum(["active", "disqualified", "winners", "delivered"]).optional(), today: z.boolean().optional(),
});

/**
 * CSV of entries including contact details (giveaway.manage: fresh authenticator check, reason, audit record).
 * POST so the reason travels in the body and the export cannot be triggered by following a link. The CSV text is
 * returned inside JSON so the admin client can run its re-authentication prompt and then save the file.
 */
export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { reason, ...filters } = await body(req, S);
  const rows = await exportEntries(await actorOf(auth), params.id, filters, reason ?? "");
  return json({ filename: `cs2police-giveaway-entries-${new Date().toISOString().slice(0, 10)}.csv`, rows: rows.length, csv: toCsv(rows, EXPORT_COLUMNS) });
});
