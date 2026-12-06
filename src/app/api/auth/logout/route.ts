import { destroySession } from "@/lib/session";
import { json, route } from "@/lib/http";

export const POST = route(async () => {
  await destroySession();
  return json({ ok: true });
});
