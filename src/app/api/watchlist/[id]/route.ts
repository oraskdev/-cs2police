import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { db } from "@/lib/db";

async function own(userId: string, id: string) {
  const it = await db.watchlistItem.findFirst({ where: { id, userId } });
  if (!it) throw new HttpError(404, "Watchlist entry not found.", "not_found");
  return it;
}

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const it = await own(user.id, id);
  const b = await body(req, z.object({ notify: z.boolean() }));
  await db.watchlistItem.update({ where: { id: it.id }, data: { notify: b.notify } });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  const it = await own(user.id, id);
  await db.watchlistItem.delete({ where: { id: it.id } });
  return json({ ok: true });
});
