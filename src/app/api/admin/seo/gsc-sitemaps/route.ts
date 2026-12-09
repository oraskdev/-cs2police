import { json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { submitSitemaps } from "@/lib/admin/gsc";

/** Resubmits our sitemaps to Google Search Console now. Same-origin (CSRF) + RBAC via adminRoute; audited. */
export const POST = adminRoute("jobs.manage", async (ctx) => {
  const r = await submitSitemaps("manual");
  if ("skipped" in r) return json({ ok: true, message: `Nothing submitted: ${r.skipped}.` });
  await ctx.log({ action: "gsc.sitemaps_submit", subjectType: "Setting", subjectId: "seo.gsc.sitemaps.last", after: { submitted: r.submitted, failed: r.failed.map((f) => f.path) }, reason: "manual resubmit from Search Console page" });
  const failed = r.failed.map((f) => `${f.path} (${f.error})`).join("; ");
  return json({ ok: true, message: `Submitted ${r.submitted.length} sitemap(s) to Google.${failed ? ` Failed: ${failed}` : ""}` });
});
