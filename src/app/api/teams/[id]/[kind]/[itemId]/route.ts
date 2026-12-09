import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { deleteItem, getItem, kindOf, membership, updateItem } from "@/lib/community/teams";

type P = { id: string; kind: string; itemId: string };

export const GET = route<P>(async (_req, { id, kind, itemId }) => {
  const { user } = await requireUser();
  await membership(user.id, id);
  return json({ item: await getItem(user.id, id, kindOf(kind), itemId) });
});

export const PATCH = route<P>(async (req, { id, kind, itemId }) => {
  const { user } = await requireUser();
  await membership(user.id, id);
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > 32 * 1024) throw new HttpError(413, "Too large.", "too_large");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await updateItem(user.id, id, kindOf(kind), itemId, parsed));
});

export const DELETE = route<P>(async (_req, { id, kind, itemId }) => {
  const { user } = await requireUser();
  await membership(user.id, id);
  return json(await deleteItem(user.id, id, kindOf(kind), itemId));
});
