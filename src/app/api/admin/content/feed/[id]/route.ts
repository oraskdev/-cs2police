import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { aiAvailable } from "@/lib/ai";
import { actorOf, moderateSourceItem } from "@/lib/admin/content";

export const POST = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, z.object({ action: z.enum(["ignore", "draft", "restore"]) }));
  if (b.action === "draft" && !aiAvailable()) return fail(409, "No AI provider key is configured, so a draft cannot be generated.", "ai_unavailable");
  return json(await moderateSourceItem(params.id, b.action, actorOf(auth, log)));
});
