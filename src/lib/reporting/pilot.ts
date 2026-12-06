import type { Prisma, ReportConsentPilot } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/session";
import { issueReportConsent, verifyReportConsent, type ReportIntent, type SignedReportConsent } from "./consent";

// Test fixtures only. These numeric identifiers are never sent to Steam or resolved to profiles.
export const PILOT_FIXTURES = ["fixture-a", "fixture-b", "fixture-c"] as const;
export type PilotFixture = typeof PILOT_FIXTURES[number];
export type PilotAction = "issue" | "simulate" | "revoke";
const fixtureIntent = (fixture: PilotFixture): ReportIntent => ({
  reporterSteamId: "76561198000027201",
  targetSteamId: "7656119800002720" + (PILOT_FIXTURES.indexOf(fixture) + 2),
  casePublicId: "CSP-FIXTURE23" + (PILOT_FIXTURES.indexOf(fixture) + 2),
  reason: "wall_hacking",
});

export function pilotView(row: ReportConsentPilot, now = new Date()) {
  return {
    fixture: row.fixture,
    reference: row.reference,
    state: row.state === "ISSUED" && row.expiresAt <= now ? "EXPIRED" : row.state,
    issuedAt: row.issuedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    consumedAt: row.consumedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    consent: (row.signed as unknown as SignedReportConsent).record,
    submissionResult: row.state === "CONSUMED" ? "SIMULATION_ONLY" : "NOT_SENT",
    providerReceipt: null,
    externalSubmission: false,
  };
}

export async function listPilot(ownerId: string) {
  const rows = await db.reportConsentPilot.findMany({ where: { ownerId }, orderBy: { fixture: "asc" } });
  return rows.map((row) => pilotView(row));
}

export async function actPilot(ownerId: string, fixture: PilotFixture, action: PilotAction, accepted: boolean, reference?: string) {
  if (!PILOT_FIXTURES.includes(fixture)) throw new HttpError(400, "Unknown test fixture.", "invalid_fixture");
  return db.$transaction(async (tx) => {
    // Serialize all actions for this owner and fixture, even before the row exists.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"reporting-pilot:" + ownerId + ":" + fixture})::bigint)`;
    const now = new Date();
    const where = { ownerId_fixture: { ownerId, fixture } };
    const prior = await tx.reportConsentPilot.findUnique({ where });
    let row: ReportConsentPilot;
    if (action === "issue") {
      if (!accepted) throw new HttpError(400, "Explicit test consent is required.", "consent_required");
      if (prior?.state === "CONSUMED") throw new HttpError(409, "This synthetic reporter/target pair has already been used.", "duplicate");
      if (prior?.state === "ISSUED" && prior.expiresAt > now) throw new HttpError(409, "An unexpired authorization already exists.", "active_consent");
      const signed = issueReportConsent(fixtureIntent(fixture), true, now.getTime());
      const data = {
        reference: signed.record.nonce,
        signed: signed as unknown as Prisma.InputJsonValue,
        state: "ISSUED",
        issuedAt: now,
        expiresAt: new Date(signed.record.expiresAt),
        consumedAt: null,
        revokedAt: null,
      };
      row = await tx.reportConsentPilot.upsert({ where, create: { ownerId, fixture, ...data }, update: data });
    } else {
      if (!prior || prior.reference !== reference || prior.state !== "ISSUED") throw new HttpError(409, "Authorization is missing, replaced, revoked or already used.", "inactive_consent");
      if (prior.expiresAt <= now) throw new HttpError(409, "Authorization expired.", "expired");
      if (!verifyReportConsent(prior.signed as unknown as SignedReportConsent, fixtureIntent(fixture), now.getTime())) throw new HttpError(409, "Consent verification failed.", "invalid_consent");
      // This is a LOCAL simulation. No provider is called and no real case is modified.
      row = await tx.reportConsentPilot.update({ where, data: action === "simulate" ? { state: "CONSUMED", consumedAt: now } : { state: "REVOKED", revokedAt: now } });
    }
    await audit({
      actorId: ownerId, actorRole: "OWNER", action: "reporting_pilot." + action,
      subjectType: "ReportConsentPilot", subjectId: row.reference,
      after: { ...pilotView(row, now), signedConsent: row.signed },
      reason: "Synthetic authorization test; no external submission",
    }, tx);
    return pilotView(row, now);
  });
}
