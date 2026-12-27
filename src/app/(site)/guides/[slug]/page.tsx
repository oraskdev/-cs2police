import { FieldNote } from "@/components/FieldNote";
import { PredictionLink } from "@/components/predictions/PredictionLink";
import { neighbours } from "@/lib/neighbours";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GUIDES, getGuide } from "@/content/guides";
import { GUIDE_CATEGORY_LABEL } from "@/content/guides/types";
import { getTool } from "@/tools/registry";
import { pageMeta, breadcrumbLd, articleLd, faqLd } from "@/lib/seo";
import { renderMarkdown } from "@/lib/content";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { Share } from "@/components/Share";
import { withAlternates } from "@/lib/i18n-seo";

export const dynamicParams = false;
export function generateStaticParams() { return GUIDES.map((g) => ({ slug: g.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = getGuide((await params).slug);
  if (!g) return {};
  return withAlternates(pageMeta({ title: g.title, description: g.description, path: `/guides/${g.slug}`, type: "article", publishedTime: g.published, modifiedTime: g.updated }), `/guides/${g.slug}`);
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = getGuide((await params).slug);
  if (!g) notFound();
  const tools = g.relatedTools.map(getTool).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
  const nearby = neighbours(GUIDES.filter((x) => x.category === g.category), (x) => x.slug === g.slug);
  const related = [...new Set([...g.relatedGuides, ...nearby.map((x) => x.slug)])].map(getGuide).filter((x): x is NonNullable<typeof x> => !!x);
  const path = `/guides/${g.slug}`;
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Guides", href: "/guides" }, { name: GUIDE_CATEGORY_LABEL[g.category], href: `/guides#${g.category}` }, { name: g.title }]} />
      <div className="mt-5 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          <header>
            <p className="eyebrow">{GUIDE_CATEGORY_LABEL[g.category]}</p>
            <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.5rem]">{g.title}</h1>
            <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{g.summary}</p>
            <p className="mt-3 text-sm text-dim">By the CS2Police editorial team · Last reviewed <time dateTime={g.updated}>{g.updated}</time></p>
          </header>
          <FieldNote path={path} />
          <div className="prose-cs mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(g.body) }} />
          {g.faq && g.faq.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold">Frequently asked questions</h2>
              <div className="mt-2">{g.faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
            </section>
          )}
          <section className="mt-10">
            <h2 className="text-xl font-bold">Sources</h2>
            <ul className="prose-cs mt-2">{g.sources.map((s) => <li key={s.url}><a href={s.url} rel="noopener nofollow" target="_blank">{s.label}</a></li>)}</ul>
          </section>
        </article>
        <aside className="space-y-6">
      {["how-to-report-a-cheater-in-cs2","how-to-review-your-own-cs2-demos","how-to-watch-and-download-cs2-demos"].includes(g.slug) &&
        <p className="panel my-5 p-4">Review your own replay with the <Link className="text-blue-2 underline" href="/cs2-cheat-checker">free CS2 demo checker</Link>. Compare round timings and possible information cues before <Link className="text-blue-2 underline" href="/report-now">preparing a report</Link>.</p>}
      <PredictionLink topic={g.slug} />
          <div className="panel p-5"><Share title={g.title} path={path} /></div>
          {related.length > 0 && (
            <div className="panel p-5">
              <h2 className="display text-base font-semibold">Related guides</h2>
              <ul className="mt-2 space-y-1 text-sm">{related.map((r) => <li key={r.slug}><Link className="inline-flex min-h-9 items-center text-blue-2 hover:underline" href={`/guides/${r.slug}`}>{r.title}</Link></li>)}</ul>
            </div>
          )}
        </aside>
      </div>
      {tools.length > 0 && (
        <section className="mt-14" aria-labelledby="gt-h">
          <h2 id="gt-h" className="text-2xl font-bold">Tools for this guide</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{tools.map((t) => <ToolCard key={t.slug} t={t} />)}</div>
        </section>
      )}
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }, { name: g.title, path }])} />
      <JsonLd data={articleLd({ title: g.title, description: g.description, path, published: g.published, modified: g.updated })} />
      {g.faq && g.faq.length > 0 && <JsonLd data={faqLd(g.faq)} />}
    </div>
  );
}
