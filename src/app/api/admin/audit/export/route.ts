import { adminRoute, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { toCsv } from "@/lib/http";
import { auditWhere, download } from "@/lib/admin/users";

const CAP = 10_000;

/** CSV export of the filtered audit log (audit.export: OWNER + re-auth). The export itself is audited. */
export const GET = adminRoute("audit.export", async ({ req, log }) => {
  const sp = new URL(req.url).searchParams;
  const lp = listParams(sp);
  const where = auditWhere(lp.get, lp.q, lp.from, lp.to);
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: CAP }), db.auditLog.count({ where })]);
  const csv = toCsv(rows.map((r) => ({ id: r.id, created_at: r.createdAt, actor_id: r.actorId ?? "system", actor_role: r.actorRole ?? "", action: r.action, subject_type: r.subjectType ?? "", subject_id: r.subjectId ?? "", reason: r.reason ?? "", before: r.before, after: r.after, ip_hash: r.ipHash ?? "" })), ["id", "created_at", "actor_id", "actor_role", "action", "subject_type", "subject_id", "reason", "before", "after", "ip_hash"]);
  await log({ action: "audit.export_csv", subjectType: "AuditLog", subjectId: "list", after: { rows: rows.length, matching: total, truncated: total > rows.length, filters: Object.fromEntries([...sp.entries()].filter(([k]) => k !== "wrap" && k !== "page")) } });
  return download(req, `cs2police-audit-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv", csv);
});
