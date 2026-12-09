import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { getLayout, LAYOUT_SCHEMA, saveLayout } from "@/lib/command-center";
import { rateLimit } from "@/lib/ratelimit";

export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ layout: await getLayout(user.id) });
});

export const PUT = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`dashboard-layout:${user.id}`, 120, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Try again later.", "rate_limited");
  return json({ layout: await saveLayout(user.id, await body(req, LAYOUT_SCHEMA)) });
});
