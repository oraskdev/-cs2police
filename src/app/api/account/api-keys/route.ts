import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { createApiKey, listApiKeys } from "@/lib/apikeys";

/** The signed-in account's keys: display prefix and usage only, never the key or its hash. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ keys: await listApiKeys(user.id) });
});

/** Create a key. The plain value is in this one response and cannot be retrieved again. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const { name } = await body(req, z.object({ name: z.string().max(200) }));
  const { key, view } = await createApiKey(user, name);
  return json({ key, id: view.id, name: view.name, prefix: view.prefix }, 201);
});
