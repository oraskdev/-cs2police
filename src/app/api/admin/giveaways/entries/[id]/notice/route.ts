import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { notifyWinner, recordWinnerReply } from "@/lib/giveaway";
import { actorOf } from "../../../shared";

export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const action = await body(req, z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("send") }).strict(),
    z.object({ mode: z.literal("manual") }).strict(),
    z.object({ mode: z.literal("reply"), tradeUrl: z.string().trim().min(1).max(200), received: z.string().datetime() }).strict(),
  ]));
  const actor = await actorOf(auth);
  if (action.mode === "reply") await recordWinnerReply(actor, params.id, action.tradeUrl, new Date(action.received));
  else await notifyWinner(actor, params.id, action.mode === "manual");
  return json({ ok: true });
});
