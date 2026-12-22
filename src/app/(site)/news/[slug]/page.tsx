import { FieldNote } from "@/components/FieldNote";
import { PredictionLink } from "@/components/predictions/PredictionLink";
import { NewsLanguages } from "@/components/NewsLanguages";
import Link from "next/link";
import { NewsEvidence } from "@/components/NewsEvidence";
import { NewsHeader } from "@/components/News";
import { newsMeta, newsLd } from "@/lib/news-media";
import { withAlternates } from "@/lib/i18n-seo";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { getNews, renderMarkdown } from "@/lib/content";
import { db } from "@/lib/db";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { Share } from "@/components/Share";

// Only the search snippet changes. Keep the published headline and story dates.
const snippets: Record<string, { title: string; description?: string }> = {
  "when-major-coaches-can-speak-during-cs2-matches": {
    title: "CS2 Major Coach Rules – When Can Coaches Talk?",
    description: "Valve allows coach communication during warmup, halftime and tactical timeouts. See who calls a timeout and how to read a broadcast clip.",
  },
  "singapore-major-720hz-oled-monitor-settings": {
    title: "Singapore Major CS2 Monitor – ASUS 720 Hz OLED Settings",
    description: "PGL chose the 24.5-inch ASUS ROG Swift OLED PG259QWS Ace. See what 720 Hz changes for players and which display settings to check at home.",
  },
  "major-best-of-three-map-veto-and-starting-sides": { title: "CS2 Major Map Veto and Starting Sides in a Best of Three" },
  "cs2-startup-crash-audio-device-override-check": { title: "CS2 Startup Crash – Check the Audio Device Override" },
};

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const n = await getNews((await params).slug);
  if (!n) return { robots: { index: false, follow: false } };
  const m = newsMeta(pageMeta({ title: snippets[n.slug]?.title ?? n.title, description: snippets[n.slug]?.description ?? n.description, path: `/news/${n.slug}`, type: "article", noindex: n.noindex }), n);
  if (n.canonicalOverride && n.canonicalOverride.startsWith("/")) m.alternates = { canonical: n.canonicalOverride };
  return n.canonicalOverride ? m : withAlternates(m, `/news/${n.slug}`);
}

export default async function NewsPage({ params }: { params: Promise<{ slug: string }> }) {
  const n = await getNews((await params).slug);
  if (!n) notFound();
  const corrections = await db.contentVersion.findMany({ where: { contentId: n.id, note: { not: null } }, orderBy: { createdAt: "desc" }, take: 10 }).catch(() => []);
  const path = `/news/${n.slug}`;
  // Adjacent stories stay linked even when a section grows beyond the first archive page.
  const adjacent = (direction: "asc" | "desc") => {
    const op = direction === "asc" ? "gt" : "lt";
    return db.contentItem.findMany({
      where: {
        type: "NEWS", status: "PUBLISHED", locale: "en", category: n.category, noindex: false, canonicalOverride: null,
        OR: [
          ...(n.publishedAt ? [{ publishedAt: { [op]: n.publishedAt } }] : []),
          { publishedAt: n.publishedAt, slug: { [op]: n.slug } },
        ],
      },
      select: { slug: true, title: true }, orderBy: [{ publishedAt: direction }, { slug: direction }], take: 2,
    }).catch(() => []);
  };
  const related = (await Promise.all([adjacent("asc"), adjacent("desc")])).flat();
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "News", href: "/news" }, { name: n.title }]} />
      <article className="mx-auto mt-5 max-w-3xl">
        <header>
          <p className="eyebrow">{n.category === "explainer" ? "Explainer" : n.category === "analysis" ? "Analysis" : "News"}</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.5rem]">{n.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{n.description}</p>
          <NewsLanguages item={n} />
          <NewsHeader item={n} />
          {n.sourceUrl && <p className="mt-3 text-sm text-dim">Source: <a className="text-blue-2 underline underline-offset-2" href={n.sourceUrl} rel="noopener nofollow" target="_blank">{n.sourceName ?? "official post"}</a></p>}
        </header>
        {n.outdatedFlag && <div className="mt-5"><Notice tone="warn" title="This article may be out of date">{n.outdatedFlag}. Check the original source for the latest information.</Notice></div>}
        <div className="prose-cs mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(n.body) }} />
        <FieldNote path={path} />
        <NewsEvidence slug={n.slug} />
      <PredictionLink topic={n.slug+" "+n.title} />
        {n.aiGenerated && <p className="mt-8 rounded-xl border border-line p-4 text-sm text-mute">This article was prepared with AI assistance. The source above provides additional context for the article.</p>}
        {corrections.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-bold">Corrections and updates</h2>
            <ul className="prose-cs mt-2">{corrections.map((c) => <li key={c.id}><time dateTime={c.createdAt.toISOString()}>{c.createdAt.toISOString().slice(0, 10)}</time>: {c.note}</li>)}</ul>
          </section>
        )}
        {related.length > 0 && <nav aria-label="Related coverage" className="panel mt-8 p-5">
          <h2 className="text-xl font-bold">More in this section</h2>
          <ul>{related.map((x) => <li key={x.slug}><Link prefetch={false} href={"/news/" + x.slug} className="inline-flex min-h-11 items-center text-blue-2 hover:underline">{x.title}</Link></li>)}</ul>
        </nav>}
        <div className="mt-8 border-t border-line pt-5"><Share title={n.title} path={path} /></div>
      </article>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "News", path: "/news" }, { name: n.title, path }])} />
      <JsonLd data={newsLd(n, path)} />
    </div>
  );
}
