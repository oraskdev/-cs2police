import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { queueInventoryJob } from "@/lib/inventory";

const S = z.object({ job: z.enum(["prices", "leaderboard", "discover"]), reason: z.string().max(500).optional() });

export const POST = adminRoute("tools.manage", async ({ auth, req, log }) => {
  const b = await body(req, S);
  return json(await queueInventoryJob(actorOf(auth, log), b.job));
});
