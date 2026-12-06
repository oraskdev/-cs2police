import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminRoute, requireReason } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { updateSetting } from "@/lib/admin/ops";
import { MODULE_TOOLS } from "@/tools/registry";
import { clearFaceitKey, faceitKey, faceitStatus, saveFaceitKey, testFaceitKey } from "@/lib/faceit";

/** FACEIT module administration. Owner only + fresh TOTP (`settings.write`). The key is never returned or logged. */
function refresh() {
  for (const t of MODULE_TOOLS) revalidatePath(`/${t.slug}`);
  revalidatePath("/tools");
}

/** Save a key: tested against FACEIT first, stored encrypted only if accepted. */
export const PUT = adminRoute("settings.write", async ({ auth, req, log }) => {
  const b = await body(req, z.object({ key: z.string().trim().min(16).max(200).regex(/^[A-Za-z0-9._-]+$/, "Unexpected characters in the key."), reason: z.string().max(500).optional() }));
  const reason = requireReason(b.reason);
  const t = await testFaceitKey(b.key);
  if (!t.ok) return fail(400, `${t.detail} The key was not saved.`, "key_rejected");
  await saveFaceitKey(b.key, auth.user.id);
  await log({ action: "integration.faceit.key_set", subjectType: "Integration", subjectId: "faceit", reason, after: { keySaved: true } });
  return json({ saved: true, detail: t.detail, status: await faceitStatus() });
});

/** Test the configured key without changing anything. */
export const POST = adminRoute("settings.write", async ({ log }) => {
  const key = await faceitKey();
  if (!key) return fail(400, "No FACEIT API key is configured.", "no_key");
  const t = await testFaceitKey(key);
  await log({ action: "integration.faceit.test", subjectType: "Integration", subjectId: "faceit", after: { ok: t.ok } });
  if (!t.ok) return fail(502, t.detail, "key_rejected");
  return json({ ok: true, detail: t.detail });
});

/** Switch the module on or off. Turning it on requires a key. */
export const PATCH = adminRoute("settings.write", async ({ auth, req, log }) => {
  const b = await body(req, z.object({ enabled: z.boolean(), reason: z.string().max(500).optional() }));
  const reason = requireReason(b.reason);
  if (b.enabled && !(await faceitKey())) return fail(400, "Add a FACEIT API key before switching the module on.", "no_key");
  await updateSetting("flag.faceit", b.enabled, actorOf(auth, log), reason);
  refresh();
  return json({ status: await faceitStatus() });
});

/** Remove the saved key and switch the module off. */
export const DELETE = adminRoute("settings.write", async ({ auth, req, log }) => {
  const b = await body(req, z.object({ reason: z.string().max(500).optional() }));
  const reason = requireReason(b.reason);
  await clearFaceitKey();
  await updateSetting("flag.faceit", false, actorOf(auth, log), reason);
  await log({ action: "integration.faceit.key_removed", subjectType: "Integration", subjectId: "faceit", reason });
  refresh();
  return json({ status: await faceitStatus() });
});
