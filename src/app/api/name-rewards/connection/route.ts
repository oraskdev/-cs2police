import { route, json } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { rewardConnection } from "@/lib/reward-connection";

// This credential is accepted only by the read-only summary. Its lifetime is bounded by this website session.
export const POST = route(async () => {
  const { session } = await requireUser();
  return json({ connection: rewardConnection(session.id) });
});
