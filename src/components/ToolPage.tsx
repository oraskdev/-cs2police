import { FieldNote } from "@/components/FieldNote";
import type { ReactNode } from "react";
import type { ToolMeta } from "@/tools/types";
import { DEPARTMENT_LABEL } from "@/tools/types";
import { departmentPath } from "@/tools/departments";
import { getNews } from "@/lib/content";
import { reading } from "./tool-reading";
import { relatedTools } from "@/tools/registry";
import Link from "next/link";
import { freeToolDescription } from "@/tools/free-seo";
import { breadcrumbLd, faqLd, softwareLd } from "@/lib/seo";
import { Crumbs, Notice, Unavailable } from "./ui";
import { JsonLd } from "./JsonLd";
import { ToolCard } from "./ToolCard";
import { Share } from "./Share";
import { FavoriteButton } from "./favorites/FavoriteButton";
import { RecentTracker } from "./favorites/RecentTracker";
import { IconTile, deptStyle } from "./icons/ToolIcon";
import { ToolRating } from "./feedback/ToolRating";
import type { Locale } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { deptLabel as localDept, linker, localizedCard } from "@/i18n/content";
import { localizedPath } from "@/i18n/pages";
import { inLanguage } from "@/lib/i18n-seo";

/** Shared shell for every tool landing page: answer-first summary, working UI, method, examples, FAQ, sources. */
export function ToolPage({ tool, children, notice, locale = "en", before }: { tool: ToolMeta; children: ReactNode; notice?: string; locale?: Locale; before?: ReactNode }) {
  const related = relatedTools(tool);
  const live = tool.status === "live";
  // Localized pages (spec section 30): translated chrome, links kept in the locale, English output unchanged.
  const t = getT(locale);
  const L = linker(locale);
  const en = locale === "en";
  const deptName = en ? DEPARTMENT_LABEL[tool.department] : localDept(locale, tool.department);
  const deptHref = L(departmentPath(tool.department));
  const selfPath = localizedPath(locale, `/${tool.slug}`);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: t("crumb.home", "Home"), href: L("/") }, { name: t("crumb.tools", "Tools"), href: L("/tools") }, { name: deptName, href: deptHref }, { name: tool.name }]} />
      {before}
      <header className="mt-5 max-w-3xl" style={deptStyle(tool.department)}>
        <p className="eyebrow"><Link href={deptHref} prefetch={false} className="dept-label underline-offset-4 hover:underline">{deptName}</Link>{live ? t("tool.freeOnline", " · Free online tool") : ""}</p>
        <div className="mt-3 flex items-center gap-4" data-h1-row="">
          <IconTile department={tool.department} slug={tool.slug} size="lg" />
          <h1 className="min-w-0 text-3xl font-bold leading-tight md:text-[2.6rem]">{tool.h1}</h1>
        </div>
        {live && <div className="mt-3"><FavoriteButton kind="tool" refId={tool.slug} label={tool.name} /><RecentTracker slug={tool.slug} /></div>}
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{tool.summary}</p>
      </header>

      <section aria-label={t("tool.region", "{name} tool", { name: tool.name })} className="mt-8">
        {notice && <div className="mb-4"><Notice tone="warn" title={t("tool.maintenance", "Maintenance notice")}>{notice}</Notice></div>}
        {tool.heuristic && <div className="mb-4"><Notice tone="warn" title={t("tool.heuristic", "Heuristic output")}>{t("tool.heuristicBody", "Results from this tool are estimates based on limited information. They are uncertain and can be wrong. Treat them as a starting point, never as proof of anything about a player or a system.")}</Notice></div>}
        {live ? (
          <div className="panel relative p-4 md:p-6">{children}</div>
        ) : (
          <Unavailable title={`${tool.name} is not available yet`}>{tool.unavailableReason ?? "This tool depends on a data source we do not have access to yet."} We do not show placeholder or invented data.</Unavailable>
        )}
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          <FieldNote path={selfPath} />
          {tool.howTo.length > 0 && (
            <>
              <h2 className="!mt-0">{t("tool.howTo", "How to use the {name}", { name: tool.name })}</h2>
              <ol>{tool.howTo.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </>
          )}
          {tool.sections.map((s) => (
            <section key={s.heading}>
              <h2>{s.heading}</h2>
              {s.body.map((p, i) => <p key={i}>{p}</p>)}
            </section>
          ))}
          {tool.examples && tool.examples.length > 0 && (
            <section>
              <h2>{t("tool.examples", "Worked examples")}</h2>
              {tool.examples.map((e) => (
                <div key={e.title}>
                  <h3>{e.title}</h3>
                  <p>{e.body}</p>
                </div>
              ))}
            </section>
          )}
          {tool.faq.length > 0 && (
            <section>
              <h2>{t("tool.faq", "Frequently asked questions")}</h2>
              <div className="not-prose">
                {tool.faq.map((f) => (
                  <details key={f.q} className="faq">
                    <summary>{f.q}</summary>
                    <div className="faq-a">{f.a}</div>
                  </details>
                ))}
              </div>
            </section>
          )}
          {!en && (
            <section>
              <h2>{t("tool.moreTitle", "Method, sources and FAQ")}</h2>
              <p>{t("tool.moreBody", "The full explanation of how this tool works, worked examples and answers to common questions are available in English.")} <Link href={`/${tool.slug}`} hrefLang="en">{t("tool.moreLink", "Read the English page")}</Link></p>
            </section>
          )}
        </article>

        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">{t("tool.about", "About this tool")}</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">{t("tool.lastReviewed", "Last reviewed")}</dt><dd className="mono text-silver"><time dateTime={tool.updated}>{tool.updated}</time></dd></div>
              <div><dt className="text-dim">{t("tool.dataDeps", "Data it depends on")}</dt><dd className="text-mute" lang={en ? undefined : "en"}>{tool.dataDeps.join("; ")}</dd></div>
              <div>
                <dt className="text-dim">{t("tool.sources", "Sources")}</dt>
                <dd>
                  <ul className="mt-1 space-y-1" lang={en ? undefined : "en"}>
                    {tool.sources.map((s) => (
                      <li key={s.url}><a href={s.url} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2 break-words">{s.label}</a></li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-line pt-4"><Share title={tool.title} path={selfPath} /></div>
          </div>
          {/* Real user ratings only; deliberately no AggregateRating structured data. */}
          {live && <ToolRating slug={tool.slug} name={tool.name} />}
          {en ? <Notice>CS2Police is independent and not affiliated with Valve or Steam. {live && <>Explore more <Link href="/tools" className="text-blue-2 underline">free CS2 tools</Link>, or use the <Link href="/report-now" className="text-blue-2 underline">free report preparation tool</Link> to identify a public Steam profile and choose a report category.</>}</Notice> : (
            <Notice>{t("tool.independent", "CS2Police is independent and not affiliated with Valve or Steam.")} {live && <><Link href={L("/tools")} className="text-blue-2 underline">{t("tool.moreTools", "More free CS2 tools")}</Link> · <Link href={L("/report-now")} className="text-blue-2 underline">{t("tool.reportTool", "Free report preparation tool")}</Link></>}</Notice>
          )}
        </aside>
      </div>

      {en && live && reading[tool.slug] && <FurtherReading links={reading[tool.slug]} />}
      {related.length > 0 && (
        <section className="mt-14" aria-labelledby="related-h">
          <h2 id="related-h" className="text-2xl font-bold">{t("tool.related", "Related tools")}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <ToolCard key={r.slug} {...localizedCard(locale, r)} />)}</div>
        </section>
      )}

      <JsonLd data={breadcrumbLd([{ name: t("crumb.home", "Home"), path: L("/") }, { name: t("crumb.tools", "Tools"), path: L("/tools") }, { name: deptName, path: deptHref }, { name: tool.name, path: selfPath }])} />
      {live && <JsonLd data={en ? softwareLd({ name: tool.name, description: freeToolDescription(tool), path: `/${tool.slug}`, updated: tool.updated }) : { ...softwareLd({ name: tool.name, description: tool.description, path: selfPath, updated: tool.updated }), inLanguage: inLanguage(locale) }} />}
      {live && tool.faq.length > 0 && <JsonLd data={faqLd(tool.faq)} />}
    </div>
  );
}

async function FurtherReading({ links }: { links: [string, string][] }) {
  // A new edition may not have been imported yet on a fresh installation.
  const visible = await Promise.all(links.map(async ([href]) =>
    !href.startsWith("/news/") || !!(await getNews(href.slice("/news/".length)))));
  if (!visible.some(Boolean)) return null;
  return <nav className="panel mt-8 p-5" aria-label="Further reading">
    <h2 className="text-lg font-semibold">Guides and references</h2>
    <ul className="mt-2">{links.map(([href,label],i) => visible[i] && (
      <li key={href}><Link href={href} prefetch={false} className="inline-flex min-h-10 items-center text-blue-2 hover:underline">{label}</Link></li>
    ))}</ul>
  </nav>;
}
