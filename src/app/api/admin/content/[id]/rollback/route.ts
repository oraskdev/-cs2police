import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, rollbackContent } from "@/lib/admin/content";

const S = z.object({ version: z.number().int().min(1), note: z.string().trim().max(300).optional() });

export const POST = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, S);
  const item = await rollbackContent(params.id, b.version, actorOf(auth, log), b.note || undefined);
  return json({ id: item.id, version: item.version });
});
