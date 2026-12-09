import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { myVotes, setVote } from "@/lib/feedback";

/** Ids of roadmap items the signed-in user has voted for. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ itemIds: await myVotes(user.id) });
});

/** `{ itemId, on }`: idempotent — voting twice keeps one vote, removing a missing vote is a no-op. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, z.object({ itemId: z.string().min(1).max(40), on: z.boolean() }).strict());
  return json(await setVote(user.id, b.itemId, b.on));
});
