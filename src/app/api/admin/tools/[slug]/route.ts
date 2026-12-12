import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { setToolOverride } from "@/lib/admin/ops";

const S = z.object({ disabled: z.boolean().optional(), notice: z.string().max(300).optional(), featuredOrder: z.union([z.number(), z.null()]).optional(), reason: z.string().max(500).optional() });

/** Per-tool override (enable/disable, maintenance notice, featured order) stored in the `tools.overrides` setting. */
export const PATCH = adminRoute<{ slug: string }>("tools.manage", async ({ auth, params, req, log }) => {
  const { reason, ...b } = await body(req, S);
  // The shared form control sends 0 for an empty number field: treat 0 / NaN as "clear".
  const patch = { ...b, ...(b.featuredOrder !== undefined ? { featuredOrder: b.featuredOrder && Number.isFinite(b.featuredOrder) ? b.featuredOrder : null } : {}) };
  const override = await setToolOverride(params.slug, patch, actorOf(auth, log), reason?.trim() || undefined);
  for (const p of [`/${params.slug}`, "/tools", "/", "/sitemap.xml", "/sitemaps/pages.xml", "/sitemaps/tools.xml", "/llms.txt", "/manifest.webmanifest"]) revalidatePath(p);
  return json({ slug: params.slug, override });
});
