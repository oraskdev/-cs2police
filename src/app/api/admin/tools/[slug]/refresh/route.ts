import { adminRoute } from "@/lib/admin";
import { json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { refreshToolData } from "@/lib/admin/ops";

export const POST = adminRoute<{ slug: string }>("tools.manage", async ({ auth, params, log }) => {
  return json(await refreshToolData(params.slug, actorOf(auth, log)));
});
