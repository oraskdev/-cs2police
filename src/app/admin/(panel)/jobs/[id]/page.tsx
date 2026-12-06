import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { redactSecrets } from "@/lib/admin/ops";
import { Card, PageHead, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Job detail" };

const pretty = (v: unknown) => JSON.stringify(redactSecrets(v), null, 2);

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await adminPage("jobs.read");
  const { id } = await params;
  const j = await db.job.findUnique({ where: { id } });
  if (!j) notFound();
  const manage = can(user.role, "jobs.manage");
  const rows: [string, React.ReactNode][] = [
    ["Status", j.status === "DEAD" ? "DEAD (dead-letter)" : j.status],
    ["Attempts", `${j.attempts} of ${j.maxAttempts}`],
    ["Created", fmtDT(j.createdAt)],
    ["Run at", fmtDT(j.runAt)],
    ["Finished", fmtDT(j.finishedAt)],
    ["Locked", j.lockedAt ? `${fmtDT(j.lockedAt)} by ${j.lockedBy ?? "unknown worker"}` : "—"],
    ["Idempotency key", j.idempotencyKey ? String(redactSecrets(j.idempotencyKey)) : "—"],
  ];
  return (
    <>
      <PageHead title={j.type} lead={`Job ${j.id}`} actions={<Link href="/admin/jobs" className="btn btn-ghost btn-sm">← Jobs</Link>} />
      <div className="grid gap-4">
        <Card title="Summary">
          <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">{rows.map(([k, v]) => <div key={k}><dt className="text-xs uppercase tracking-wider text-dim">{k}</dt><dd className="mono break-all">{v}</dd></div>)}</dl>
          <div className="mt-4 flex flex-wrap items-start gap-2">
            {(j.status === "DEAD" || j.status === "DISCARDED") ? <ActionButton tone="primary" label="Retry" url={`/api/admin/jobs/${j.id}`} payload={{ action: "retry" }} confirm="Re-queue this job to run now with a fresh attempt counter. Handlers are idempotent, so repeating it is safe." disabled={!manage} disabledReason="Requires jobs.manage" />
              : <ActionButton label="Retry" url={`/api/admin/jobs/${j.id}`} disabled disabledReason={`Only dead-letter or discarded jobs can be retried (this job is ${j.status})`} />}
            {j.status === "DEAD" ? <ActionButton tone="danger" label="Discard" url={`/api/admin/jobs/${j.id}`} payload={{ action: "discard" }} confirm="Mark this job as discarded. The record is kept and can still be retried." disabled={!manage} disabledReason="Requires jobs.manage" />
              : <ActionButton label="Discard" url={`/api/admin/jobs/${j.id}`} disabled disabledReason="Only dead-letter jobs can be discarded" />}
          </div>
        </Card>
        <Card title="Last error">{j.lastError ? <pre className="mono overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-xs text-[#ffd4d4]">{String(redactSecrets(j.lastError))}</pre> : <p className="text-sm text-mute">No error recorded.</p>}</Card>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Payload"><pre className="mono max-h-96 overflow-auto rounded-lg border border-line bg-ink p-3 text-xs text-silver">{pretty(j.payload)}</pre></Card>
          <Card title="Result">{j.result === null ? <p className="text-sm text-mute">No result recorded{j.status === "DONE" ? "." : " — the job has not completed."}</p> : <pre className="mono max-h-96 overflow-auto rounded-lg border border-line bg-ink p-3 text-xs text-silver">{pretty(j.result)}</pre>}</Card>
        </div>
        <p className="text-xs text-dim">Payload, result and error text are redacted before display: values under key/token/secret-like field names, long random-looking strings, bearer tokens, key=… URL parameters and email addresses are replaced with “[redacted]”.</p>
      </div>
    </>
  );
}
