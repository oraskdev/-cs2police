import { z } from "zod";
import { adminRoute, requireReason } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { reportingKey, reportingBuild } from "@/lib/reporting-build";
import { releaseState, configuredHook, serviceHook } from "@/lib/reporting-release";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";

export const POST = adminRoute("reporting.release", async ({ auth, req, log }) => {
  const input = await body(req, z.object({
    version: z.string().max(64), target: z.enum(["previous", "corrected"]),
    confirmation: z.string(), reason: z.string().max(500), hook: z.string().max(512).optional(),
  }).strict());
  const reason = requireReason(input.reason);
  if (input.confirmation !== (input.target === "previous" ? "REVERT" : "RESTORE")) return fail(400, "Check the confirmation word.");
  const hook = configuredHook() ?? serviceHook(input.hook);
  if (!hook) return fail(400, "Use the deploy hook for this Render service.");
  const before = await releaseState();
  if (input.version !== before.version || (before.desired === input.target && reportingBuild === input.target))
    return fail(409, "The selected release has changed or is already live. Refresh this page.");
  if (!(await rateLimit(reportingKey, 1, 90)).ok) return fail(429, "Wait 90 seconds before requesting another deployment.");
  const audit = { subjectType: "ReportingRelease", subjectId: reportingKey, before: before.desired, after: input.target, reason };
  await log({ ...audit, action: "reporting.deploy.requested" });
  const setting = await db.setting.upsert({
    where: { key: reportingKey }, update: { value: input.target, updatedBy: auth.user.id },
    create: { key: reportingKey, value: input.target, updatedBy: auth.user.id },
  });
  const result = await fetch(hook, { method: "POST", redirect: "error", signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!result?.ok) {
    await db.setting.updateMany({ where: { key: reportingKey, updatedAt: setting.updatedAt }, data: { value: before.desired } });
    await log({ ...audit, action: "reporting.deploy.unconfirmed" });
    return fail(502, "Render did not confirm the request. The previous selection was restored. Check Render before retrying.");
  }
  await log({ ...audit, action: "reporting.deploy.accepted" });
  return json({ accepted: true });
});
