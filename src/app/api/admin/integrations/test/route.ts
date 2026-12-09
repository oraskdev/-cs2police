import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { getIntegration, testIntegration } from "@/lib/integrations";

/**
 * "Test connection": one bounded, read-only request to the provider, made server-side.
 * POST only (CSRF-checked by adminRoute), owner/admin only (`system.read`), rate-limited, audited.
 * The response carries ok / HTTP status / duration / a fixed message — never a key, URL or provider response body.
 */
export const POST = adminRoute("system.read", async ({ auth, req, log }) => {
  const b = await body(req, z.object({ id: z.string().trim().min(1).max(40).regex(/^[a-z0-9_-]+$/) }));
  const def = getIntegration(b.id);
  if (!def) return fail(404, "Unknown integration.", "not_found");
  if (!def.test) return fail(400, def.testNote, "no_test");
  const rl = await rateLimit(`integration-test:${auth.user.id}`, 20, 600);
  if (!rl.ok) return fail(429, "Too many connection tests. Wait a few minutes and try again.", "rate_limited");
  const r = await testIntegration(def.id);
  if (!r) return fail(400, def.testNote, "no_test");
  await log({ action: "integration.test", subjectType: "Integration", subjectId: def.id, after: { ok: r.ok, status: r.status, ms: r.ms } });
  return json({ id: def.id, ...r, at: new Date().toISOString() });
});
