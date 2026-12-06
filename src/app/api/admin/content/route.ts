import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, createContent } from "@/lib/admin/content";

export const POST = adminRoute("content.write", async ({ auth, req, log }) => {
  const raw = await body(req, z.record(z.string(), z.unknown()));
  const item = await createContent(raw, actorOf(auth, log));
  return json({ id: item.id, version: item.version }, 201);
});
