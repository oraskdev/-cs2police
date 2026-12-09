import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { getAuth, requireUser } from "@/lib/session";
import { rateTool, ratingSummary, removeRating } from "@/lib/feedback";

const Slug = z.string().regex(/^[a-z0-9-]{1,80}$/);

/** Public summary for one tool: average and count only once enough real ratings exist; plus your own rating. */
export const GET = route(async (req) => {
  const p = Slug.safeParse(new URL(req.url).searchParams.get("tool") ?? "");
  if (!p.success) return fail(400, "Unknown tool.", "validation");
  const a = await getAuth();
  return json(await ratingSummary(p.data, a?.user.id ?? null));
});

/** `{ tool, stars }`: one rating per user per tool; rating again changes it. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, z.object({ tool: Slug, stars: z.number().int().min(1).max(5) }).strict());
  return json(await rateTool(user.id, b.tool, b.stars));
});

/** `{ tool }`: withdraw your rating. */
export const DELETE = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, z.object({ tool: Slug }).strict());
  return json(await removeRating(user.id, b.tool));
});
