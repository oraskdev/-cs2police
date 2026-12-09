import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { deleteDemo, getDemo } from "@/lib/demo/service";

/** One of the caller's analyses (status while processing, full results when done). 404 for anyone else's. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  return json(await getDemo(user.id, id));
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteDemo(user.id, id);
  return json({ deleted: 1 });
});
