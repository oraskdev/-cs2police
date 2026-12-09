import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { Card, PageHead, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { translationOverview } from "@/lib/admin/translations";

export const metadata = { title: "Translations" };
export const dynamic = "force-dynamic";

export default async function TranslationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("content.read");
  const sp = await searchParams;
  const filter = typeof sp.locale === "string" ? sp.locale : "";
  const canReview = can(user.role, "content.publish");
  const { rows, locales } = await translationOverview();
  const shown = filter ? rows.filter((r) => r.locale === filter) : rows;
  return (
    <>
      <PageHead
        title="Translations"
        lead="Localized pages by language. Machine translations are shown to visitors but are noindex, left out of hreflang and the languages sitemap. Mark a page reviewed only after a fluent person has checked it against the English page."
      />
      <Card title="Coverage by language">
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Coverage by language</caption>
            <thead><tr><th scope="col">Language</th><th scope="col">Pages translated</th><th scope="col">Reviewed (indexable)</th><th scope="col">Interface strings</th><th scope="col">Direction</th></tr></thead>
            <tbody>
              {locales.map((l) => (
                <tr key={l.locale}>
                  <td><a className="text-blue-2 underline" href={`/admin/translations?locale=${l.locale}`}>{l.name}</a> <span lang={l.locale} className="text-dim">{l.native}</span> <span className="mono text-xs text-dim">/{l.locale}</span></td>
                  <td className="mono">{l.pages} / {l.total}</td>
                  <td className="mono">{l.reviewed}</td>
                  <td className="mono">{l.messages}%</td>
                  <td className="mono">{l.dir}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4">
        <Card title={filter ? `Pages: ${locales.find((l) => l.locale === filter)?.name ?? filter}` : "Pages: all languages"}>
          {filter && <p className="mb-3 text-sm"><a className="text-blue-2 underline" href="/admin/translations">Show all languages</a></p>}
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Localized pages and their review status</caption>
              <thead><tr><th scope="col">Page</th><th scope="col">Lang</th><th scope="col">Translated</th><th scope="col">Status</th><th scope="col">Last change</th><th scope="col">Action</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.locale}${r.path}`}>
                    <td>
                      {r.exists ? <a className="mono text-blue-2 underline" href={r.url} target="_blank" rel="noopener">{r.url}</a> : <span className="mono text-dim">{r.url}</span>}
                      <span className="block text-xs text-dim">English: <span className="mono">{r.path}</span></span>
                    </td>
                    <td className="mono">{r.locale}</td>
                    <td className="mono">
                      {r.coverage === null ? <span className="text-dim">not translated</span> : `${r.coverage}%`}
                      {r.missing.length > 0 && <span className="block max-w-[16rem] truncate text-xs text-dim" title={r.missing.join(", ")}>missing: {r.missing.join(", ")}</span>}
                    </td>
                    <td>
                      <span className={`badge ${r.status === "reviewed" ? "badge-blue" : ""}`}>{r.status === "reviewed" ? "reviewed · indexable" : "machine · noindex"}</span>
                      <span className="block text-xs text-dim">{r.source === "database" ? "set in admin" : "from manifest"}</span>
                    </td>
                    <td className="text-xs text-mute">{r.updatedAt ? <>{fmtDT(r.updatedAt)}{r.reviewerName ? <> · {r.reviewerName}</> : null}</> : "—"}{r.note && <span className="block">{r.note}</span>}</td>
                    <td>
                      {r.status === "reviewed" ? (
                        <ActionButton small label="Mark machine" url="/api/admin/translations" payload={{ locale: r.locale, path: r.path, status: "machine" }} disabled={!canReview} disabledReason="Requires content.publish"
                          confirm="The page becomes noindex and leaves the hreflang cluster and the languages sitemap." successText="Marked machine" />
                      ) : (
                        <ActionButton small tone="primary" label="Mark reviewed" url="/api/admin/translations" payload={{ locale: r.locale, path: r.path, status: "reviewed" }}
                          disabled={!canReview || !r.exists || r.coverage !== 100} disabledReason={!canReview ? "Requires content.publish" : !r.exists ? "No translation yet" : r.coverage !== 100 ? "Translation incomplete" : undefined}
                          confirm="Confirm that a fluent person has checked this page against the English version. It becomes indexable, joins the hreflang cluster and is listed in the languages sitemap."
                          fields={[{ name: "note", label: "Reviewer note (optional)", placeholder: "Reviewed by … on …" }]} successText="Marked reviewed" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-dim">Translations live in src/i18n/messages/&lt;locale&gt;.json (interface) and src/i18n/content/&lt;locale&gt;.json (page text). The committed default status is in src/i18n/review.json; changes made here override it without a deploy. Run <span className="mono">npm run i18n:check</span> to find missing keys.</p>
        </Card>
      </div>
    </>
  );
}
