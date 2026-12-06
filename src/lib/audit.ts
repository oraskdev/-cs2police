import { db } from "./db";
import type { Prisma } from "@prisma/client";

export type AuditInput = {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  subjectType?: string;
  subjectId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  ipHash?: string | null;
};

const SENSITIVE = /secret|token|password|totp|evidence|email/i;

/** Redacts sensitive keys before anything is written to the audit trail. */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[…]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    if (typeof (value as { toJSON?: unknown }).toJSON === "function") return String(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE.test(k) && v ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** Append-only audit record. The table rejects UPDATE/DELETE via a database trigger. */
export async function audit(a: AuditInput, tx: Prisma.TransactionClient | typeof db = db) {
  await tx.auditLog.create({
    data: {
      actorId: a.actorId ?? null,
      actorRole: a.actorRole ?? null,
      action: a.action,
      subjectType: a.subjectType,
      subjectId: a.subjectId,
      before: a.before === undefined ? undefined : (redact(a.before) as Prisma.InputJsonValue),
      after: a.after === undefined ? undefined : (redact(a.after) as Prisma.InputJsonValue),
      reason: a.reason,
      ipHash: a.ipHash ?? null,
    },
  });
}
