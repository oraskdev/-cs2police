import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf, createRedirect } from "@/lib/admin/content";

const S = z.object({ fromPath: z.string().max(300), toPath: z.string().max(300).optional().nullable(), status: z.union([z.number(), z.string()]) });

export const POST = adminRoute("content.write", async ({ auth, req, log }) => {
  const b = await body(req, S);
  const r = await createRedirect({ ...b, status: Number(b.status) }, actorOf(auth, log));
  return json({ id: r.id }, 201);
});
