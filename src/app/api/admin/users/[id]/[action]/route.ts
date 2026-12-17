import type { NextRequest } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import type { Permission } from "@/lib/rbac";
import {
  actorFromAuth, addNote, addRiskFlag, assignRole, deleteUser, grantPredictions, grantPremium, resolveRiskFlag, revokePremium, revokeSessions,
  sendNotice, setRestriction, suspendUser, unsuspendUser, ROLES, type Actor,
} from "@/lib/admin/users";

type P = { id: string; action: string };
type Run = (c: { actor: Actor; id: string; req: NextRequest; q: URLSearchParams }) => Promise<unknown>;

const Reason = z.object({ reason: z.string().max(500) });

/**
 * One POST endpoint per user action: /api/admin/users/:id/:action.
 * Each action is bound to its own permission through adminRoute (CSRF + RBAC + TOTP + re-auth for sensitive ones);
 * the object-level rules and the audit record live in src/lib/admin/users.ts.
 */
const ACTIONS: Record<string, { perm: Permission; run: Run }> = {
  suspend: { perm: "users.moderate", run: async ({ actor, id, req }) => suspendUser(actor, id, (await body(req, Reason)).reason) },
  unsuspend: { perm: "users.moderate", run: async ({ actor, id, req }) => unsuspendUser(actor, id, (await body(req, Reason)).reason) },
  "restrict-reporting": { perm: "users.moderate", run: async ({ actor, id, req }) => setRestriction(actor, id, "reporting", true, (await body(req, Reason)).reason) },
  "unrestrict-reporting": { perm: "users.moderate", run: async ({ actor, id, req }) => setRestriction(actor, id, "reporting", false, (await body(req, Reason)).reason) },
  "restrict-checkout": { perm: "users.moderate", run: async ({ actor, id, req }) => setRestriction(actor, id, "checkout", true, (await body(req, Reason)).reason) },
  "unrestrict-checkout": { perm: "users.moderate", run: async ({ actor, id, req }) => setRestriction(actor, id, "checkout", false, (await body(req, Reason)).reason) },
  // ?sid=<sessionId> revokes one session; without it, all of the user's sessions.
  sessions: { perm: "users.moderate", run: async ({ actor, id, req, q }) => revokeSessions(actor, id, (await body(req, Reason)).reason, q.get("sid") ?? undefined) },
  role: { perm: "roles.assign", run: async ({ actor, id, req }) => { const b = await body(req, Reason.extend({ role: z.enum(ROLES as [string, ...string[]]) })); return assignRole(actor, id, b.role as (typeof ROLES)[number], b.reason); } },
  "prediction-grant": { perm: "users.entitle", run: async ({actor,id,req}) => {
    const b=await body(req,Reason.extend({plan:z.enum(["Premium","Ultimate"]),days:z.enum(["1","7","30","365"])}).strict());
    return grantPredictions(actor,id,b.plan==="Ultimate"?"ultimate":"premium",Number(b.days),b.reason);
  }},
  "entitlement-grant": { perm: "users.entitle", run: async ({ actor, id, req }) => { const b = await body(req, Reason.extend({ casePublicId: z.string().max(40).optional() })); return grantPremium(actor, id, b.reason, b.casePublicId || null); } },
  // ?eid=<entitlementId>
  "entitlement-revoke": { perm: "users.entitle", run: async ({ actor, id, req, q }) => revokePremium(actor, id, q.get("eid") ?? "", (await body(req, Reason)).reason) },
  notice: { perm: "users.notify", run: async ({ actor, id, req }) => { const b = await body(req, Reason.extend({ subject: z.string().max(150), body: z.string().max(4000), email: z.string().optional() })); return sendNotice(actor, id, { subject: b.subject, body: b.body, email: b.email === "yes" }, b.reason); } },
  note: { perm: "users.moderate", run: async ({ actor, id, req }) => addNote(actor, id, (await body(req, z.object({ body: z.string().max(4000) }))).body) },
  "flag-add": { perm: "users.moderate", run: async ({ actor, id, req }) => { const b = await body(req, Reason.extend({ flag: z.string().max(40) })); return addRiskFlag(actor, id, b.flag, b.reason); } },
  // ?flag=<flag>
  "flag-resolve": { perm: "users.moderate", run: async ({ actor, id, req, q }) => resolveRiskFlag(actor, id, q.get("flag") ?? "", (await body(req, Reason)).reason) },
  delete: { perm: "users.delete", run: async ({ actor, id, req }) => deleteUser(actor, id, (await body(req, Reason)).reason) },
};

const HANDLERS = Object.fromEntries(
  Object.entries(ACTIONS).map(([name, a]) => [
    name,
    adminRoute<P>(a.perm, async ({ auth, params, req }) => json({ ok: true, result: await a.run({ actor: await actorFromAuth(auth), id: params.id, req, q: new URL(req.url).searchParams }) })),
  ]),
);

export async function POST(req: NextRequest, ctx: { params: Promise<P> }) {
  const { action } = await ctx.params;
  const h = Object.hasOwn(HANDLERS, action) ? HANDLERS[action] : undefined;
  if (!h) return fail(404, "Not found.", "not_found");
  return h(req, ctx);
}
