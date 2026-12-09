import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { createSuggestion, listMine } from "@/lib/feedback";
import { BODY_MAX, TITLE_MAX } from "@/lib/feedback-shared";

const S = z.object({
  title: z.string().max(TITLE_MAX * 2),
  body: z.string().max(BODY_MAX * 2),
  toolSlug: z.string().max(80).optional().nullable(),
}).strict();

/** The signed-in user's own suggestions, including ones still waiting for review. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ suggestions: await listMine(user.id) });
});

/** New suggestions are stored as `pending` and stay private until a moderator approves them. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  const item = await createSuggestion(user.id, b);
  return json({ ok: true, id: item.id, status: item.status }, 201);
});
