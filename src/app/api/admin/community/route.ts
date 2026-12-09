import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute, requireReason } from "@/lib/admin";
import { setCommunityHidden } from "@/lib/community/moderation";

const S = z.object({ kind: z.enum(["listing", "team", "tournament"]), id: z.string().min(1).max(40), hidden: z.boolean(), reason: z.string().max(500).optional() }).strict();

/** Hide or restore a Team Finder listing, team or tournament (moderation). Reason required; audited. */
export const POST = adminRoute("cases.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const why = requireReason(b.reason);
  const r = await setCommunityHidden(b.kind, b.id, b.hidden, why);
  await ctx.log({ action: b.hidden ? "community.hide" : "community.unhide", subjectType: b.kind === "listing" ? "TeamFinderListing" : b.kind === "team" ? "Team" : "Tournament", subjectId: b.id, before: r.before, after: r.after, reason: why });
  return json({ ok: true, hidden: b.hidden });
});
