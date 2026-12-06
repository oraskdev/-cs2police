import { hmac, randomToken, safeEqual } from "@/lib/crypto";
import { isSteamId64 } from "@/lib/steam/ids";

/** Local consent evidence only: not a Steam credential or Valve authorization. */
export const REPORT_CONSENT_VERSION = "2026-12-06-v1";
export const REPORT_CONSENT_TTL_MS = 5 * 60_000;
const PURPOSE = "report-consent-v1";
const REASONS = ["aim_hacking", "wall_hacking", "other_hacking", "griefing", "abusive_comms"] as const;
export type ConsentReason = typeof REASONS[number];
export type ReportIntent = {
  reporterSteamId: string;
  targetSteamId: string;
  casePublicId: string;
  reason: ConsentReason;
};
export type ReportConsent = ReportIntent & {
  version: typeof REPORT_CONSENT_VERSION;
  nonce: string;
  issuedAt: number;
  expiresAt: number;
};
export type SignedReportConsent = { record: ReportConsent; signature: string };

function canonical(r: ReportConsent): string {
  return JSON.stringify([r.version, r.reporterSteamId, r.targetSteamId, r.casePublicId, r.reason, r.nonce, r.issuedAt, r.expiresAt]);
}
function validIntent(i: ReportIntent): boolean {
  return isSteamId64(i.reporterSteamId) && isSteamId64(i.targetSteamId)
    && i.reporterSteamId !== i.targetSteamId
    && /^CSP-[A-Z2-9]{10}$/.test(i.casePublicId)
    && REASONS.includes(i.reason);
}

/** Server-only. Caller must authenticate the reporter, verify ownership and display the consent text. */
export function issueReportConsent(intent: ReportIntent, accepted: boolean, now = Date.now()): SignedReportConsent {
  if (accepted !== true || !validIntent(intent) || !Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER - REPORT_CONSENT_TTL_MS) {
    throw new Error("Invalid reporting consent");
  }
  const record: ReportConsent = {
    reporterSteamId: intent.reporterSteamId,
    targetSteamId: intent.targetSteamId,
    casePublicId: intent.casePublicId,
    reason: intent.reason,
    version: REPORT_CONSENT_VERSION,
    nonce: randomToken(32),
    issuedAt: now,
    expiresAt: now + REPORT_CONSENT_TTL_MS,
  };
  return { record, signature: hmac(canonical(record), PURPOSE) };
}

/** Integrity and expiry verification only. A durable, atomic nonce claim is separately required before use. */
export function verifyReportConsent(signed: SignedReportConsent, expected: ReportIntent, now = Date.now()): boolean {
  try {
    const { record: r, signature } = signed;
    if (!validIntent(expected) || !validIntent(r) || r.version !== REPORT_CONSENT_VERSION
      || !Number.isSafeInteger(now) || !Number.isSafeInteger(r.issuedAt) || !Number.isSafeInteger(r.expiresAt)
      || r.issuedAt < 0 || now < r.issuedAt || now >= r.expiresAt
      || r.expiresAt - r.issuedAt !== REPORT_CONSENT_TTL_MS
      || !/^[A-Za-z0-9_-]{43}$/.test(r.nonce) || !/^[a-f0-9]{64}$/.test(signature)
      || r.reporterSteamId !== expected.reporterSteamId || r.targetSteamId !== expected.targetSteamId
      || r.casePublicId !== expected.casePublicId || r.reason !== expected.reason) return false;
    return safeEqual(signature, hmac(canonical(r), PURPOSE));
  } catch { return false; }
}
