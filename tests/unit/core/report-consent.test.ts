import { describe, expect, it } from "vitest";
import { issueReportConsent, verifyReportConsent, REPORT_CONSENT_TTL_MS, type ReportIntent } from "@/lib/reporting/consent";

const now = 1_800_000_000_000;
const intent: ReportIntent = {
  reporterSteamId: "76561198000027201",
  targetSteamId: "76561198000027202",
  casePublicId: "CSP-ABCDEFG234",
  reason: "wall_hacking",
};

describe("local report consent evidence", () => {
  it("requires explicit consent and valid, distinct individual SteamIDs", () => {
    expect(() => issueReportConsent(intent, false, now)).toThrow();
    expect(() => issueReportConsent({ ...intent, targetSteamId: intent.reporterSteamId }, true, now)).toThrow();
    expect(() => issueReportConsent({ ...intent, reporterSteamId: "invalid" }, true, now)).toThrow();
  });
  it("verifies only the original case, identities and reason", () => {
    const signed = issueReportConsent(intent, true, now);
    expect(verifyReportConsent(signed, intent, now)).toBe(true);
    expect(verifyReportConsent(signed, { ...intent, targetSteamId: "76561198000027203" }, now)).toBe(false);
    expect(verifyReportConsent(signed, { ...intent, reporterSteamId: "76561198000027203" }, now)).toBe(false);
    expect(verifyReportConsent(signed, { ...intent, casePublicId: "CSP-ABCDEFG235" }, now)).toBe(false);
    expect(verifyReportConsent(signed, { ...intent, reason: "aim_hacking" }, now)).toBe(false);
  });
  it("rejects altered records and invalid signatures", () => {
    const signed = issueReportConsent(intent, true, now);
    const altered = { ...signed, record: { ...signed.record, reason: "aim_hacking" as const } };
    expect(verifyReportConsent(altered, { ...intent, reason: "aim_hacking" }, now)).toBe(false);
    expect(verifyReportConsent({ ...signed, signature: "0".repeat(64) }, intent, now)).toBe(false);
  });
  it("rejects future or expired consent and uses distinct nonces", () => {
    const signed = issueReportConsent(intent, true, now);
    expect(verifyReportConsent(signed, intent, now - 1)).toBe(false);
    expect(verifyReportConsent(signed, intent, now + REPORT_CONSENT_TTL_MS - 1)).toBe(true);
    expect(verifyReportConsent(signed, intent, now + REPORT_CONSENT_TTL_MS)).toBe(false);
    expect(issueReportConsent(intent, true, now).record.nonce).not.toBe(signed.record.nonce);
  });
});
