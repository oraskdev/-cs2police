import { withAlternates } from "@/lib/i18n-seo";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { pageMeta, breadcrumbLd, articleLd } from "@/lib/seo";
import { getNews, renderMarkdown } from "@/lib/content";
import { db } from "@/lib/db";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { Share } from "@/components/Share";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const n = await getNews((await params).slug);
  if (!n) return { robots: { index: false, follow: false } };
  const m = pageMeta({ title: n.title, description: n.description, path: `/news/${n.slug}`, type: "article", noindex: n.noindex, publishedTime: (n.publishedAt ?? n.createdAt).toISOString(), modifiedTime: n.updatedAt.toISOString() });
  if (n.canonicalOverride && n.canonicalOverride.startsWith("/")) m.alternates = { canonical: n.canonicalOverride };
  return n.canonicalOverride ? m : withAlternates(m, `/news/${n.slug}`);
}

export default async function NewsPage({ params }: { params: Promise<{ slug: string }> }) {
  const n = await getNews((await params).slug);
  if (!n) notFound();
  const corrections = await db.contentVersion.findMany({ where: { contentId: n.id, note: { not: null } }, orderBy: { createdAt: "desc" }, take: 10 }).catch(() => []);
  const path = `/news/${n.slug}`;
  const pub = n.publishedAt ?? n.createdAt;
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "News", href: "/news" }, { name: n.title }]} />
      <article className="mx-auto mt-5 max-w-3xl">
        <header>
          <p className="eyebrow">{n.category === "explainer" ? "Explainer" : n.category === "analysis" ? "Analysis" : "News"}</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.5rem]">{n.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{n.description}</p>
          <p className="mt-3 text-sm text-dim">Published <time dateTime={pub.toISOString()}>{pub.toISOString().slice(0, 10)}</time> · Updated <time dateTime={n.updatedAt.toISOString()}>{n.updatedAt.toISOString().slice(0, 10)}</time>{n.sourceUrl && <> · Source: <a className="text-blue-2 underline underline-offset-2" href={n.sourceUrl} rel="noopener nofollow" target="_blank">{n.sourceName ?? "official post"}</a></>}</p>
        </header>
        {n.outdatedFlag && <div className="mt-5"><Notice tone="warn" title="This article may be out of date">{n.outdatedFlag}. Check the original source for the latest information.</Notice></div>}
        <div className="prose-cs mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(n.body) }} />
        {n.aiGenerated && <p className="mt-8 rounded-xl border border-line p-4 text-sm text-mute">This article was prepared with AI assistance. The linked source gives the original announcement and its publication context.</p>}
        {corrections.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-bold">Corrections and updates</h2>
            <ul className="prose-cs mt-2">{corrections.map((c) => <li key={c.id}><time dateTime={c.createdAt.toISOString()}>{c.createdAt.toISOString().slice(0, 10)}</time>: {c.note}</li>)}</ul>
          </section>
        )}
        <div className="mt-8 border-t border-line pt-5"><Share title={n.title} path={path} /></div>
      </article>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "News", path: "/news" }, { name: n.title, path }])} />
      <JsonLd data={articleLd({ title: n.title, description: n.description, path, published: pub.toISOString(), modified: n.updatedAt.toISOString(), news: true })} />
    </div>
  );
}
