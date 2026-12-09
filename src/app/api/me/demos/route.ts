import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { demoLimits, deleteAllDemos, listDemos } from "@/lib/demo/service";

/** The caller's own demo analyses and their upload limits. Private: only ever the caller's rows. */
export const GET = route(async () => {
  const { user } = await requireUser();
  const [demos, limits] = await Promise.all([listDemos(user.id), demoLimits(user.id)]);
  return json({ demos, limits });
});

/** Delete all of the caller's demo analyses (and any temp file still waiting to be parsed). */
export const DELETE = route(async () => {
  const { user } = await requireUser();
  return json({ deleted: await deleteAllDemos(user.id) });
});
