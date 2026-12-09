import { revalidatePath } from "next/cache";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { MarkSchema, markTranslation } from "@/lib/admin/translations";

/** Mark a localized page reviewed (indexable, in hreflang and the languages sitemap) or back to machine (noindex). */
export const POST = adminRoute("content.publish", async ({ auth, req, log }) => {
  const b = await body(req, MarkSchema);
  const row = await markTranslation(b, { id: auth.user.id, name: auth.user.personaName, log });
  // English pages carry the hreflang cluster too, so refresh everything cached (rare, staff-only action).
  revalidatePath("/", "layout");
  return json({ ok: true, status: row.status, message: row.status === "reviewed" ? "Marked reviewed: the page is now indexable." : "Marked machine: the page is noindex again." });
});
