import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { HttpError, mfaFresh, reauthFresh, type Auth } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { actPilot, listPilot, PILOT_FIXTURES } from "@/lib/reporting/pilot";

function requirePilotOwner(auth: Auth, mutating = false) {
  if (process.env.REPORTING_PILOT_ENABLED !== "1" || auth.user.role !== "OWNER" || !auth.user.isSuperAdmin) throw new HttpError(404, "Not found.", "not_found");
  if (!auth.user.totpEnabledAt || !mfaFresh(auth.session) || (mutating && !reauthFresh(auth.session))) throw new HttpError(403, "Enable two-factor authentication and verify it again before testing.", "mfa_required");
}

export const GET = adminRoute("settings.read", async ({ auth }) => {
  requirePilotOwner(auth);
  return json({ mode: "simulation_only", records: await listPilot(auth.user.id) });
});

const Input = z.object({
  fixture: z.enum(PILOT_FIXTURES),
  action: z.enum(["issue", "simulate", "revoke"]),
  accepted: z.boolean().default(false),
  reference: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(),
}).strict();

export const POST = adminRoute("settings.read", async ({ auth, req }) => {
  requirePilotOwner(auth, true);
  const allowed = await rateLimit("reporting-pilot:" + auth.user.id, 30, 3600);
  if (!allowed.ok) throw new HttpError(429, "Pilot rate limit reached.", "rate_limited");
  const input = await body(req, Input);
  const record = await actPilot(auth.user.id, input.fixture, input.action, input.accepted, input.reference);
  return json({ mode: "simulation_only", record });
});
