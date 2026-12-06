import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PUBLISH_RULES, canonicalUrl, localeOptions, publicPath, publishIssues } from "@/lib/admin/content";
import { Card, Empty, PageHead, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { ContentEditor } from "@/components/admin/content/Editor";
import { PublishButton } from "@/components/admin/content/PublishButton";
import { DiffView } from "@/components/admin/content/DiffView";
import { STATUS_BADGE } from "@/components/admin/content/ContentNav";

export const metadata = { title: "Edit content" };

const dtLocal = (d: Date | null) => (d ? d.toISOString().slice(0, 16) : "");

export default async function ContentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("content.read");
  const { id } = await params;
  const sp = await searchParams;
  const c = await db.contentItem.findUnique({ where: { id }, include: { versions: { orderBy: { version: "desc" }, take: 100 } } });
  if (!c) notFound();
  const canWrite = can(user.role, "content.write"), canPublish = can(user.role, "content.publish");
  const [locales, siblings, editors] = await Promise.all([
    localeOptions(),
    db.contentItem.findMany({ where: { type: c.type, slug: c.slug, id: { not: c.id } }, select: { id: true, locale: true, status: true, version: true }, orderBy: { locale: "asc" } }),
    db.user.findMany({ where: { id: { in: [...new Set([...c.versions.map((v) => v.editedById), c.authorId, c.reviewerId].filter((x): x is string => !!x))] } }, select: { id: true, personaName: true } }),
  ]);
  const name = (uid: string | null) => (uid ? editors.find((e) => e.id === uid)?.personaName ?? "Unknown user" : "System");
  const blocking = publishIssues(c, { aiVerified: true });
  const prov = (c.provenance && typeof c.provenance === "object" && !Array.isArray(c.provenance) ? c.provenance : {}) as { model?: string; validator?: { ok?: boolean; issues?: unknown }; reviewedBy?: string; reviewedAt?: string; translatedFrom?: string; sourceLocale?: string };
  const vIssues = Array.isArray(prov.validator?.issues) ? prov.validator.issues.map(String) : [];
  const reviewer = prov.reviewedBy ? await db.user.findUnique({ where: { id: prov.reviewedBy }, select: { personaName: true } }) : null;
  const taken = new Set([c.locale, ...siblings.map((s) => s.locale)]);
  const freeLocales = locales.filter((l) => !taken.has(l.code));
  const localeEnabled = locales.find((l) => l.code === c.locale)?.enabled ?? false;
  const api = `/api/admin/content/${c.id}`;

  const diffN = Number(typeof sp.diff === "string" ? sp.diff : NaN);
  const against = typeof sp.against === "string" ? sp.against : "previous";
  const dv = Number.isInteger(diffN) ? c.versions.find((v) => v.version === diffN) : undefined;
  const base = dv ? (against === "current" ? c.versions.find((v) => v.version === c.version) : c.versions.find((v) => v.version === dv.version - 1)) : undefined;

  return (
    <>
      <PageHead
        title={c.title}
        lead={`${c.type} · ${c.locale} · v${c.version} · created ${fmtDT(c.createdAt)} by ${name(c.authorId)}`}
        actions={<>
          <Link href="/admin/content" className="btn btn-ghost btn-sm">← Content</Link>
          {c.status === "PUBLISHED" && localeEnabled && <a className="btn btn-ghost btn-sm" href={publicPath(c)} target="_blank" rel="noopener">View public page</a>}
        </>}
      />

      {c.outdatedFlag && <p role="status" className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]"><strong>Flagged as outdated:</strong> {c.outdatedFlag}. Re-check the source, correct if needed, and publish again to clear the flag.</p>}

      <div className="grid gap-4">
        <Card title="Workflow">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`badge ${STATUS_BADGE[c.status] ?? ""}`}>{c.status}</span>
            {c.aiGenerated && <span className="badge badge-blue">AI-generated</span>}
            {c.noindex && <span className="badge">noindex</span>}
            {!localeEnabled && <span className="badge badge-warn">Locale not enabled — never indexed</span>}
            <span className="text-mute">{c.publishedAt ? `First published ${fmtDT(c.publishedAt)}` : "Never published"}{c.scheduledFor ? ` · planned for ${fmtDT(c.scheduledFor)}` : ""}</span>
          </div>
          <p className="mt-2 text-xs text-dim">Draft → submit for review → publish → unpublish. Canonical URL: <span className="mono break-all">{canonicalUrl(c)}</span></p>

          {c.aiGenerated && (
            <div className="mt-3 rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">AI draft provenance</p>
              <ul className="mt-1 space-y-1 text-mute">
                <li>Model: <span className="mono">{prov.model ?? "not recorded"}</span></li>
                <li>Source-backed validator: {prov.validator ? (prov.validator.ok ? <span className="badge badge-ok">passed</span> : <span className="badge badge-danger">failed</span>) : "not recorded"}{vIssues.length > 0 && <ul className="ml-4 mt-1 list-disc text-[#ffd4d4]">{vIssues.map((i) => <li key={i}>{i}</li>)}</ul>}</li>
                <li>Human verification: {prov.reviewedAt ? `verified against the source by ${reviewer?.personaName ?? "a former staff member"} on ${fmtDT(prov.reviewedAt)}` : "not yet verified"}</li>
              </ul>
              {vIssues.length > 0 && <p className="mt-2 text-xs text-dim">The validator result was recorded when the draft was generated; it is not re-run on edits. Check every listed point against the source before publishing.</p>}
            </div>
          )}

          {c.status !== "PUBLISHED" && blocking.length > 0 && (
            <div className="mt-3 rounded-xl border border-[#7a2d3a] bg-[rgba(255,107,107,.06)] p-3 text-sm" role="status">
              <p className="font-semibold text-[#ffd4d4]">Cannot be published yet:</p>
              <ul className="ml-4 mt-1 list-disc text-mute">{blocking.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-start gap-3">
            {(c.status === "DRAFT" || c.status === "UNPUBLISHED") && <ActionButton label="Submit for review" url={`${api}/transition`} payload={{ action: "submit" }} disabled={!canWrite} disabledReason="Requires content.write" />}
            {c.status !== "PUBLISHED" && <PublishButton id={c.id} aiGenerated={c.aiGenerated} blocking={blocking} canPublish={canPublish} republish={!!c.publishedAt} />}
            {(c.status === "REVIEW" || c.status === "UNPUBLISHED") && <ActionButton label="Back to draft" url={`${api}/transition`} payload={{ action: "to_draft" }} disabled={!canWrite} disabledReason="Requires content.write" />}
            {c.status === "PUBLISHED" && <ActionButton label="Unpublish" tone="danger" url={`${api}/transition`} payload={{ action: "unpublish" }} confirm="This removes the article from the public site immediately. Its URL will return 404 unless you add a redirect." reason disabled={!canPublish} disabledReason="Requires content.publish" />}
          </div>
        </Card>

        <ContentEditor id={c.id} status={c.status} origin={env.origin} locales={locales} canWrite={canWrite} rules={PUBLISH_RULES}
          key={c.version}
          initial={{ type: c.type, title: c.title, slug: c.slug, locale: c.locale, description: c.description, body: c.body, category: c.category ?? "", sourceUrl: c.sourceUrl ?? "", sourceName: c.sourceName ?? "", sourcePublishedAt: dtLocal(c.sourcePublishedAt), canonicalOverride: c.canonicalOverride ?? "", noindex: c.noindex, scheduledFor: dtLocal(c.scheduledFor) }} />

        <div id="history" className="scroll-mt-20">
          <Card title="Version history">
            {dv && (
              <div className="mb-4 grid gap-3 rounded-xl border border-line-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{base ? `Changes from v${base.version} to v${dv.version}` : `v${dv.version} is the first version — nothing to compare with`}</h3>
                  <Link className="btn btn-ghost btn-sm" href={`/admin/content/${c.id}#history`}>Close diff</Link>
                </div>
                {base && (against === "current" ? <>
                  <DiffView label="Title" before={dv.title} after={base.title} />
                  <DiffView label="Description" before={dv.description} after={base.description} />
                  <DiffView label="Body" before={dv.body} after={base.body} />
                </> : <>
                  <DiffView label="Title" before={base.title} after={dv.title} />
                  <DiffView label="Description" before={base.description} after={dv.description} />
                  <DiffView label="Body" before={base.body} after={dv.body} />
                </>)}
                {base && against === "current" && <p className="text-xs text-dim">Shown as: what changed between v{dv.version} and the current v{base.version}.</p>}
              </div>
            )}
            {c.versions.length === 0 ? <Empty>No stored versions. This item was created before versioning (for example by the news draft job); the first save will create one.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Version history</caption>
                  <thead><tr><th scope="col">Version</th><th scope="col">Saved</th><th scope="col">Editor</th><th scope="col">Note / correction</th><th scope="col">Actions</th></tr></thead>
                  <tbody>
                    {c.versions.map((v) => (
                      <tr key={v.id}>
                        <td className="mono whitespace-nowrap">v{v.version}{v.version === c.version && <span className="badge badge-blue ml-2">current</span>}</td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(v.createdAt)}</td>
                        <td>{name(v.editedById)}</td>
                        <td className="max-w-[320px] break-words">{v.note ? (v.note.startsWith("Correction:") ? <><span className="badge badge-warn mr-1">Correction</span>{v.note.slice(11).trim()}</> : v.note) : <span className="text-dim">—</span>}</td>
                        <td>
                          <span className="flex flex-wrap items-start gap-2">
                            {v.version > 1 && c.versions.some((x) => x.version === v.version - 1) && <Link className="btn btn-ghost btn-sm" href={`/admin/content/${c.id}?diff=${v.version}#history`}>Diff vs previous</Link>}
                            {v.version !== c.version && <Link className="btn btn-ghost btn-sm" href={`/admin/content/${c.id}?diff=${v.version}&against=current#history`}>Diff vs current</Link>}
                            {v.version !== c.version && <ActionButton small label="Roll back to this" url={`${api}/rollback`} payload={{ version: v.version }} confirm={`Creates a new version (v${c.version + 1}) that copies the title, description and body of v${v.version}. History is kept.`} fields={[{ name: "note", label: "Note (optional)", placeholder: "Why roll back?" }]} disabled={!canWrite} disabledReason="Requires content.write" />}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-xs text-dim">Versions store title, description and body. Rolling back never deletes history; it adds a new version. Showing the latest 100 versions.</p>
          </Card>
        </div>

        <Card title="Translations">
          {prov.translatedFrom && <p className="mb-2 text-sm text-mute">This item was created as a translation of <Link className="text-blue-2 underline" href={`/admin/content/${prov.translatedFrom}`}>the {prov.sourceLocale ?? "original"} version</Link>.</p>}
          {siblings.length === 0 ? <p className="text-sm text-mute">No other locale versions of this item exist.</p> : (
            <ul className="flex flex-wrap gap-2">{siblings.map((s) => <li key={s.id}><Link className="btn btn-ghost btn-sm" href={`/admin/content/${s.id}`}><span className="mono">{s.locale}</span> · {s.status} · v{s.version}</Link></li>)}</ul>
          )}
          <div className="mt-3">
            <ActionButton label="Create translation draft" url={`${api}/translate`} confirm="Creates a DRAFT copy with the same slug in the chosen locale. The copy starts untranslated — translate it before review." fields={[{ name: "locale", label: "Locale", type: "select", options: freeLocales.map((l) => l.code), required: true }]} disabled={!canWrite || freeLocales.length === 0} disabledReason={!canWrite ? "Requires content.write" : "Every available locale already has a version"} successText="Translation draft created — it is listed above." />
          </div>
          <p className="mt-2 text-xs text-dim">Enabled locales: {locales.filter((l) => l.enabled).map((l) => l.code).join(", ")}. Planned: {locales.filter((l) => !l.enabled).map((l) => l.code).join(", ") || "none"}. Content in a locale that is not enabled is never indexed and never added to sitemaps, even when published.</p>
        </Card>
      </div>
    </>
  );
}
