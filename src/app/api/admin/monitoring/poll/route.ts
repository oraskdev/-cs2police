import { json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf, requestPoll } from "@/lib/admin/safety";

/** Enqueues one `watchlist.poll` job. Idempotent per minute. */
export const POST = adminRoute("jobs.manage", async (ctx) => {
  const r = await requestPoll(actorOf(ctx));
  return json({ ok: true, ...r, message: r.queued ? "Poll queued. The worker picks it up on its next cycle; the result appears under “Recent poll runs”." : "A manual poll was already queued this minute. Nothing new was added." });
});
