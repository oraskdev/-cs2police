import { json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { db } from "@/lib/db";

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  const r = await db.matchRecord.deleteMany({ where: { id, userId: user.id } });
  if (!r.count) throw new HttpError(404, "Match not found.", "not_found");
  return json({ deleted: 1 });
});
