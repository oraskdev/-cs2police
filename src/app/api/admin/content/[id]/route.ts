import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, saveContent } from "@/lib/admin/content";

export const PATCH = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const raw = await body(req, z.record(z.string(), z.unknown()));
  const item = await saveContent(params.id, raw, actorOf(auth, log));
  return json({ id: item.id, version: item.version, slug: item.slug });
});
