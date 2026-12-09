import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { startTournament } from "@/lib/tournaments/service";

/** POST: organizer closes registration and generates the bracket or schedule. */
export const POST = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  return json(await startTournament(user, id));
});
