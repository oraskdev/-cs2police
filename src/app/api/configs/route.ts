import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { listMine, publish } from "@/lib/config-library/server";
import { DESCRIPTION_MAX, LIBRARY_TYPES, TITLE_MAX } from "@/lib/config-library/shared";

const S = z.object({
  configId: z.string().min(1).max(40),
  title: z.string().max(TITLE_MAX * 2),
  description: z.string().max(DESCRIPTION_MAX * 2).optional(),
  type: z.enum(LIBRARY_TYPES),
  anonymous: z.boolean().optional(),
}).strict();

/** The signed-in user's own library entries (every status). */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ configs: await listMine(user.id) });
});

/** Publish a snapshot of one of your own vault configs. 201 published/queued, 422 blocked by validation, 409 duplicate. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const r = await publish(user.id, await body(req, S));
  if (r.ok) return json(r, 201);
  if (r.reason === "blocked") return json({ ...r, error: r.findings.filter((f) => f.severity === "block").map((f) => f.message).join(" ") }, 422);
  const o = r.original;
  return json({ ...r, error: o.yours ? "You have already published this config." : o.pending ? "An identical config is already waiting for review." : "This config is already in the library. Link to the original instead of publishing a copy." }, 409);
});
