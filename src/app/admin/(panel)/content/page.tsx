import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { CONTENT_STATUSES, CONTENT_TYPES, localeOptions } from "@/lib/admin/content";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtD, fmtDT } from "@/components/admin/ui";
import { ContentNav, STATUS_BADGE } from "@/components/admin/content/ContentNav";

export const metadata = { title: "Content" };

type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

const FAILING: Prisma.ContentItemWhereInput = { aiGenerated: true, status: { in: ["DRAFT", "REVIEW"] }, provenance: { path: ["validator", "ok"], equals: false } };

function validatorIssues(p: unknown): string[] {
  const v = (p as { validator?: { ok?: boolean; issues?: unknown } } | null)?.validator;
  return v && v.ok === false && Array.isArray(v.issues) ? v.issues.map(String) : [];
}

const mondayOf = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };

async function Calendar({ sp }: { sp: SP }) {
  const raw = one(sp, "cal");
  const start = mondayOf(/^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : new Date(Date.now() - 14 * 86400_000));
  const WEEKS = 8;
  const end = new Date(start.getTime() + WEEKS * 7 * 86400_000);
  const items = await db.contentItem.findMany({
    where: { OR: [{ scheduledFor: { gte: start, lt: end } }, { publishedAt: { gte: start, lt: end } }] },
    select: { id: true, title: true, type: true, status: true, locale: true, scheduledFor: true, publishedAt: true }, take: 500,
  });
  type Entry = { id: string; title: string; type: string; status: string; locale: string; at: Date; kind: "Planned" | "Published" };
  const entries: Entry[] = [];
  for (const c of items) {
    if (c.publishedAt && c.publishedAt >= start && c.publishedAt < end) entries.push({ ...c, at: c.publishedAt, kind: "Published" });
    if (c.scheduledFor && c.scheduledFor >= start && c.scheduledFor < end && c.status !== "PUBLISHED") entries.push({ ...c, at: c.scheduledFor, kind: "Planned" });
  }
  entries.sort((a, b) => a.at.getTime() - b.at.getTime());
  const shift = (n: number) => `/admin/content?view=calendar&cal=${new Date(start.getTime() + n * 7 * 86400_000).toISOString().slice(0, 10)}`;
  const thisWeek = mondayOf(new Date()).getTime();
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link className="btn btn-ghost btn-sm" href={shift(-WEEKS)}>← Earlier</Link>
        <Link className="btn btn-ghost btn-sm" href="/admin/content?view=calendar">Today</Link>
        <Link className="btn btn-ghost btn-sm" href={shift(WEEKS)}>Later →</Link>
        <span className="text-sm text-mute">{fmtD(start)} → {fmtD(new Date(end.getTime() - 86400_000))} (weeks start Monday, UTC)</span>
      </div>
      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: WEEKS }, (_, w) => {
          const ws = new Date(start.getTime() + w * 7 * 86400_000), we = new Date(ws.getTime() + 7 * 86400_000);
          const list = entries.filter((e) => e.at >= ws && e.at < we);
          return (
            <li key={w} className={`panel min-w-0 p-3 ${ws.getTime() === thisWeek ? "!border-blue" : ""}`}>
              <h3 className="text-sm font-semibold">Week of {fmtD(ws)}{ws.getTime() === thisWeek && <span className="badge badge-blue ml-2">This week</span>}</h3>
              {list.length === 0 ? <p className="mt-2 text-xs text-dim">Nothing planned or published.</p> : (
                <ul className="mt-2 space-y-2">
                  {list.map((e) => (
                    <li key={`${e.id}-${e.kind}`} className="rounded-lg border border-line p-2 text-sm">
                      <p className="text-xs text-dim"><span className={`badge ${e.kind === "Published" ? "badge-ok" : "badge-blue"}`}>{e.kind}</span> <span className="mono">{fmtDT(e.at)}</span></p>
                      <Link className="mt-1 block break-words font-semibold text-blue-2 hover:underline" href={`/admin/content/${e.id}`}>{e.title}</Link>
                      <p className="text-xs text-dim">{e.type} · {e.locale} · {e.status}</p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-dim">“Planned” uses each item’s planned publication date. It is a planning aid — nothing is published automatically.</p>
    </>
  );
}

async function Queue() {
  const items = await db.contentItem.findMany({
    where: { OR: [{ status: "REVIEW" }, { outdatedFlag: { not: null } }, FAILING] },
    orderBy: [{ updatedAt: "desc" }], take: 200,
    select: { id: true, title: true, type: true, status: true, locale: true, aiGenerated: true, outdatedFlag: true, provenance: true, updatedAt: true },
  });
  if (!items.length) return <Empty>The quality queue is empty: nothing is awaiting review, flagged as outdated, or failing the draft validator.</Empty>;
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Content quality queue</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">Status</th><th scope="col">Why it is here</th><th scope="col">Updated</th></tr></thead>
        <tbody>
          {items.map((c) => {
            const issues = c.aiGenerated && c.status !== "PUBLISHED" ? validatorIssues(c.provenance) : [];
            return (
              <tr key={c.id}>
                <td className="max-w-[320px]"><Link className="break-words font-semibold text-blue-2 hover:underline" href={`/admin/content/${c.id}`}>{c.title}</Link><span className="block text-xs text-dim">{c.type} · {c.locale}{c.aiGenerated ? " · AI-generated" : ""}</span></td>
                <td><span className={`badge ${STATUS_BADGE[c.status] ?? ""}`}>{c.status}</span></td>
                <td>
                  <ul className="space-y-1 text-sm">
                    {c.status === "REVIEW" && <li>Awaiting review</li>}
                    {c.outdatedFlag && <li><span className="badge badge-warn">Outdated</span> {c.outdatedFlag}</li>}
                    {issues.length > 0 && <li><span className="badge badge-danger">Validator failed</span> {issues.join("; ")}</li>}
                  </ul>
                </td>
                <td className="whitespace-nowrap text-mute">{fmtDT(c.updatedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function ContentList({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await adminPage("content.read");
  const sp = await searchParams;
  const view = one(sp, "view") === "calendar" ? "calendar" : one(sp, "view") === "queue" ? "queue" : "list";
  const canWrite = can(user.role, "content.write");
  const lp = listParams(sp);
  const type = (CONTENT_TYPES as readonly string[]).includes(one(sp, "type")) ? one(sp, "type") : "";
  const status = (CONTENT_STATUSES as readonly string[]).includes(one(sp, "status")) ? one(sp, "status") : "";
  const locale = /^[a-z]{2}(-[a-z]{2})?$/.test(one(sp, "locale")) ? one(sp, "locale") : "";
  const outdated = one(sp, "outdated") === "1";
  const ai = one(sp, "ai") === "1" ? true : one(sp, "ai") === "0" ? false : undefined;
  const where: Prisma.ContentItemWhereInput = {
    ...(type ? { type } : {}), ...(status ? { status } : {}), ...(locale ? { locale } : {}),
    ...(outdated ? { outdatedFlag: { not: null } } : {}), ...(ai === undefined ? {} : { aiGenerated: ai }),
    ...(lp.q ? { OR: [{ title: { contains: lp.q, mode: "insensitive" } }, { slug: { contains: lp.q.toLowerCase() } }] } : {}),
  };
  const [review, outdatedN, failing, drafts, published, locales] = await Promise.all([
    db.contentItem.count({ where: { status: "REVIEW" } }), db.contentItem.count({ where: { outdatedFlag: { not: null } } }), db.contentItem.count({ where: FAILING }),
    db.contentItem.count({ where: { status: "DRAFT" } }), db.contentItem.count({ where: { status: "PUBLISHED" } }), localeOptions(),
  ]);
  const [items, total] = view === "list" ? await Promise.all([
    db.contentItem.findMany({ where, orderBy: { updatedAt: "desc" }, skip: lp.skip, take: lp.take, select: { id: true, title: true, slug: true, type: true, status: true, locale: true, aiGenerated: true, outdatedFlag: true, noindex: true, version: true, updatedAt: true, publishedAt: true, scheduledFor: true } }),
    db.contentItem.count({ where }),
  ]) : [[], 0];
  return (
    <>
      <PageHead title="Content (CMS)" lead="News, guides and pages with versioning, review workflow and source provenance."
        actions={canWrite ? <Link href="/admin/content/new" className="btn btn-primary btn-sm">New content</Link> : <span className="inline-flex flex-col gap-1"><button type="button" className="btn btn-primary btn-sm" disabled>New content</button><span className="text-xs text-dim">Requires content.write</span></span>} />
      <ContentNav current={view === "list" ? "/admin/content" : `/admin/content?view=${view}`} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Awaiting review" value={review} href="/admin/content?status=REVIEW" />
        <Kpi label="Flagged outdated" value={outdatedN} href="/admin/content?outdated=1" />
        <Kpi label="AI drafts failing validator" value={failing} href="/admin/content?view=queue" />
        <Kpi label="Drafts" value={drafts} href="/admin/content?status=DRAFT" />
        <Kpi label="Published" value={published} href="/admin/content?status=PUBLISHED" />
      </div>

      {view === "calendar" && <Card title="Editorial calendar"><Calendar sp={sp} /></Card>}
      {view === "queue" && <Card title="Content quality queue"><Queue /></Card>}
      {view === "list" && (
        <>
          <FilterBar action="/admin/content">
            <F label="Search" name="q"><input id="f-q" name="q" className="input" type="search" defaultValue={lp.q} placeholder="Title or slug" /></F>
            <F label="Type" name="type"><select id="f-type" name="type" className="select" defaultValue={type}><option value="">All</option>{CONTENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F>
            <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status}><option value="">All</option>{CONTENT_STATUSES.map((t) => <option key={t}>{t}</option>)}</select></F>
            <F label="Locale" name="locale"><select id="f-locale" name="locale" className="select" defaultValue={locale}><option value="">All</option>{locales.map((l) => <option key={l.code} value={l.code}>{l.code}</option>)}</select></F>
            <F label="AI-generated" name="ai"><select id="f-ai" name="ai" className="select" defaultValue={ai === undefined ? "" : ai ? "1" : "0"}><option value="">All</option><option value="1">AI-generated</option><option value="0">Human-written</option></select></F>
            <label className="flex min-h-11 items-center gap-2 text-sm text-mute"><input type="checkbox" name="outdated" value="1" defaultChecked={outdated} />Outdated only</label>
          </FilterBar>
          {items.length === 0 ? <Empty>{total === 0 && !type && !status && !locale && !outdated && ai === undefined && !lp.q ? "No content yet. Create the first item or wait for the news feed to produce drafts." : "No content matches these filters."}</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Content items</caption>
                <thead><tr><th scope="col">Title</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Locale</th><th scope="col">Flags</th><th scope="col" className="text-right">Version</th><th scope="col">Updated</th><th scope="col">Published</th></tr></thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id}>
                      <td className="max-w-[340px]"><Link className="break-words font-semibold text-blue-2 hover:underline" href={`/admin/content/${c.id}`}>{c.title}</Link><span className="mono block break-all text-xs text-dim">{c.slug}</span></td>
                      <td>{c.type}</td>
                      <td><span className={`badge ${STATUS_BADGE[c.status] ?? ""}`}>{c.status}</span></td>
                      <td className="mono">{c.locale}</td>
                      <td><span className="flex flex-wrap gap-1">{c.aiGenerated && <span className="badge badge-blue">AI</span>}{c.outdatedFlag && <span className="badge badge-warn" title={c.outdatedFlag}>Outdated</span>}{c.noindex && <span className="badge">noindex</span>}{!c.aiGenerated && !c.outdatedFlag && !c.noindex && <span className="text-dim">—</span>}</span></td>
                      <td className="mono text-right">v{c.version}</td>
                      <td className="whitespace-nowrap text-mute">{fmtDT(c.updatedAt)}</td>
                      <td className="whitespace-nowrap text-mute">{fmtD(c.publishedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={lp.page} size={lp.size} total={total} base="/admin/content" params={{ q: lp.q || undefined, type: type || undefined, status: status || undefined, locale: locale || undefined, outdated: outdated ? "1" : undefined, ai: ai === undefined ? undefined : ai ? "1" : "0" }} />
        </>
      )}
    </>
  );
}
