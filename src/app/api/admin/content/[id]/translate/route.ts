import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, createTranslation } from "@/lib/admin/content";

export const POST = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, z.object({ locale: z.string().trim().min(2).max(10) }));
  const item = await createTranslation(params.id, b.locale, actorOf(auth, log));
  return json({ id: item.id, locale: item.locale }, 201);
});
