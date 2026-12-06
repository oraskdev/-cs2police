import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, deleteRedirect, updateRedirect } from "@/lib/admin/content";

const S = z.object({ toPath: z.string().max(300).optional(), status: z.union([z.number(), z.string()]).optional() });

export const PATCH = adminRoute<{ id: string }>("content.write", async ({ auth, params, req, log }) => {
  const b = await body(req, S);
  const patch: Record<string, unknown> = {};
  if (b.toPath !== undefined) patch.toPath = b.toPath;
  if (b.status !== undefined && b.status !== "") patch.status = Number(b.status);
  const r = await updateRedirect(params.id, patch, actorOf(auth, log));
  return json({ id: r.id });
});

export const DELETE = adminRoute<{ id: string }>("content.write", async ({ auth, params, log }) => {
  await deleteRedirect(params.id, actorOf(auth, log));
  return json({ ok: true });
});
