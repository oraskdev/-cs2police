import { revalidatePath } from "next/cache";
import { adminRoute } from "@/lib/admin";
import { json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { clearToolCache } from "@/lib/admin/ops";

export const POST = adminRoute<{ slug: string }>("tools.manage", async ({ auth, params, log }) => {
  const cleared = await clearToolCache(params.slug, actorOf(auth, log));
  revalidatePath(`/${params.slug}`);
  return json({ slug: params.slug, cleared });
});
