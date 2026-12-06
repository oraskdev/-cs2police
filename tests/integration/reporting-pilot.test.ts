import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { actPilot, listPilot } from "@/lib/reporting/pilot";

const owner = "synthetic-pilot-" + randomUUID();

afterAll(async () => {
  await db.reportConsentPilot.deleteMany({ where: { ownerId: owner } });
  await db.$disconnect();
});

describe("isolated reporting authorization sandbox", () => {
  it("requires consent; revokes and replaces only unused authorization; prevents concurrent reuse", async () => {
    await expect(actPilot(owner, "fixture-a", "issue", false)).rejects.toMatchObject({ code: "consent_required" });
    const first = await actPilot(owner, "fixture-a", "issue", true);
    expect(first.externalSubmission).toBe(false);
    await expect(actPilot(owner, "fixture-a", "issue", true)).rejects.toMatchObject({ code: "active_consent" });
    const revoked = await actPilot(owner, "fixture-a", "revoke", false, first.reference);
    expect(revoked.state).toBe("REVOKED");
    await expect(actPilot(owner, "fixture-a", "simulate", false, first.reference)).rejects.toMatchObject({ code: "inactive_consent" });
    const fresh = await actPilot(owner, "fixture-a", "issue", true);
    expect(fresh.reference).not.toBe(first.reference);
    await expect(actPilot(owner, "fixture-a", "simulate", false, first.reference)).rejects.toMatchObject({ code: "inactive_consent" });
    const both = await Promise.allSettled([
      actPilot(owner, "fixture-a", "simulate", false, fresh.reference),
      actPilot(owner, "fixture-a", "simulate", false, fresh.reference),
    ]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(both.filter((r) => r.status === "rejected")).toHaveLength(1);
    await expect(actPilot(owner, "fixture-a", "issue", true)).rejects.toMatchObject({ code: "duplicate" });
    expect((await listPilot(owner))[0]).toMatchObject({ state: "CONSUMED", externalSubmission: false, submissionResult: "SIMULATION_ONLY", providerReceipt: null });
    expect(await db.auditLog.count({ where: { actorId: owner, action: "reporting_pilot.simulate" } })).toBe(1);
  });
  it("rejects expired records and separates owners", async () => {
    const issued = await actPilot(owner, "fixture-b", "issue", true);
    await db.reportConsentPilot.update({
      where: { ownerId_fixture: { ownerId: owner, fixture: "fixture-b" } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(actPilot(owner, "fixture-b", "simulate", false, issued.reference)).rejects.toMatchObject({ code: "expired" });
    expect(await listPilot(owner + "-other")).toEqual([]);
    await expect(actPilot(owner + "-other", "fixture-b", "simulate", false, issued.reference)).rejects.toMatchObject({ code: "inactive_consent" });
    expect((await actPilot(owner, "fixture-b", "issue", true)).reference).not.toBe(issued.reference);
  });
});
