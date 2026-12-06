import type { Prisma } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { Card, Empty, F, FilterBar, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { ContentNav } from "@/components/admin/content/ContentNav";

export const metadata = { title: "Redirects" };

export default async function RedirectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("content.read");
  const sp = await searchParams;
  const lp = listParams(sp);
  const st = sp.status === "301" || sp.status === "410" ? Number(sp.status) : undefined;
  const canWrite = can(user.role, "content.write");
  const where: Prisma.RedirectWhereInput = { ...(st ? { status: st } : {}), ...(lp.q ? { OR: [{ fromPath: { contains: lp.q.toLowerCase() } }, { toPath: { contains: lp.q.toLowerCase() } }] } : {}) };
  const [rows, total] = await Promise.all([db.redirect.findMany({ where, orderBy: { createdAt: "desc" }, skip: lp.skip, take: lp.take }), db.redirect.count({ where })]);
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdBy).filter((x): x is string => !!x))] } }, select: { id: true, personaName: true } });
  const noWrite = "Requires content.write";
  return (
    <>
      <PageHead title="Redirects" lead="Permanent (301) redirects and 410 “gone” rules for retired URLs. Every change is audited." />
      <ContentNav current="/admin/content/redirects" />
      <Card title="Add a rule">
        <ActionButton label="New redirect" tone="primary" url="/api/admin/content/redirects" disabled={!canWrite} disabledReason={noWrite} successText="Rule created"
          confirm="301 = moved permanently to the target. 410 = gone for good (leave the target empty)."
          fields={[
            { name: "fromPath", label: "From path (lowercase, starts with /)", required: true, placeholder: "/old-page" },
            { name: "status", label: "Status", type: "select", options: ["301", "410"], required: true },
            { name: "toPath", label: "To path (301 only; starts with /)", placeholder: "/new-page" },
          ]} />
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-dim">
          <li>The source must start with “/”, be lowercase, and contain no query string or fragment. Trailing slashes are removed.</li>
          <li>A redirect cannot point to itself, and chains are rejected: the target may not itself be redirected, and no existing rule may point at the new source.</li>
          <li>Targets are internal paths only — external URLs are not allowed. The home page, /admin and /api cannot be redirected.</li>
        </ul>
      </Card>
      <div className="mt-4">
        <FilterBar action="/admin/content/redirects">
          <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={lp.q} placeholder="Path contains…" /></F>
          <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={st ? String(st) : ""}><option value="">All</option><option value="301">301 redirect</option><option value="410">410 gone</option></select></F>
        </FilterBar>
        {rows.length === 0 ? <Empty>{lp.q || st ? "No rules match these filters." : "No redirect rules yet."}</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Redirect rules</caption>
              <thead><tr><th scope="col">From</th><th scope="col">Status</th><th scope="col">To</th><th scope="col">Created</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono max-w-[260px] break-all">{r.fromPath}</td>
                    <td><span className={`badge ${r.status === 410 ? "badge-warn" : "badge-blue"}`}>{r.status}</span></td>
                    <td className="mono max-w-[260px] break-all">{r.toPath ?? <span className="text-dim">— (gone)</span>}</td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(r.createdAt)}<span className="block text-xs text-dim">{r.createdBy ? users.find((u) => u.id === r.createdBy)?.personaName ?? "Unknown user" : "System"}</span></td>
                    <td>
                      <span className="flex flex-wrap items-start gap-2">
                        <ActionButton small label="Edit" method="PATCH" url={`/api/admin/content/redirects/${r.id}`} disabled={!canWrite} disabledReason={noWrite}
                          confirm={`Editing ${r.fromPath}. Leave a field empty to keep its current value. Switching to 410 removes the target.`}
                          fields={[{ name: "status", label: `Status (now ${r.status})`, type: "select", options: ["301", "410"] }, { name: "toPath", label: "New target path", placeholder: r.toPath ?? "/new-page" }]} />
                        <ActionButton small label="Delete" tone="danger" method="DELETE" url={`/api/admin/content/redirects/${r.id}`} disabled={!canWrite} disabledReason={noWrite} confirm={`Delete the rule for ${r.fromPath}? The path will stop redirecting immediately.`} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={lp.page} size={lp.size} total={total} base="/admin/content/redirects" params={{ q: lp.q || undefined, status: st ? String(st) : undefined }} />
      </div>
    </>
  );
}
