import { notFound } from "next/navigation";
import { withAlternates } from "@/lib/i18n-seo";
import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { publishedNews } from "@/lib/content";

export const revalidate = 300;
type Props = { searchParams: Promise<{ page?: string | string[] }> };
const PAGE_SIZE = 60;

function archivePage(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d{0,4}$/.test(value)) notFound();
  return Number(value);
}

export async function generateMetadata({ searchParams }: Props) {
  const page = archivePage((await searchParams).page);
  if (page > 1) return pageMeta({ title: `CS2 News Archive — Page ${page}`, description: "Browse earlier Counter-Strike 2 tournament reports, patch coverage and practical explainers, with dates and links to the original sources.", path: `/news?page=${page}` });
  return withAlternates(pageMeta({ title: "CS2 News & Patch Notes Explained in Plain English", description: "Counter-Strike 2 updates summarised from Valve’s official posts: what changed and what it means for players, always linked to the original source.", path: "/news" }), "/news");
}

export default async function NewsIndex({ searchParams }: Props) {
  const page = archivePage((await searchParams).page);
  const rows = await publishedNews(PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  if (page > 1 && !rows.length) notFound();
  const items = rows.slice(0, PAGE_SIZE);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "News" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">News</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 news and patch notes</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Follow Counter-Strike 2 tournaments and updates, or read an explainer on how a change affects your next match. Each article links to its source.</p>
        <p className="mt-3 flex flex-wrap gap-3 text-sm"><Link href="/patch-tracker" className="text-blue-2 underline underline-offset-4">Patch tracker (raw official posts)</Link><a href="/news/rss.xml" className="text-blue-2 underline underline-offset-4">RSS feed</a></p>
      </header>
      {items.length === 0 ? (
        <p className="panel mt-8 p-6 text-mute">No reviewed articles have been published yet. We do not publish unreviewed or invented news. Until then, the <Link href="/patch-tracker" className="text-blue-2 underline underline-offset-4">patch tracker</Link> lists Valve’s official posts as they appear.</p>
      ) : (
        <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((n) => (
            <Link key={n.id} href={`/news/${n.slug}`} prefetch={false} className="panel panel-hover p-5">
              <span className="text-xs text-mute">{n.category === "explainer" ? "Explainer · " : n.category === "analysis" ? "Analysis · " : ""}</span>
              <time className="mono text-xs text-dim" dateTime={(n.publishedAt ?? n.createdAt).toISOString()}>{(n.publishedAt ?? n.createdAt).toISOString().slice(0, 10)}</time>
              <span className="display mt-1 block text-lg font-semibold">{n.title}</span>
              <span className="mt-1 block text-sm text-mute">{n.description}</span>
            </Link>
          ))}
        </div>
      )}
      <nav className="mt-6 flex gap-6 text-blue-2 underline" aria-label="News archive pages">
        {page > 1 && <Link href={page === 2 ? "/news" : `/news?page=${page - 1}`}>Newer articles</Link>}
        {rows.length > PAGE_SIZE && <Link href={`/news?page=${page + 1}`}>Older articles</Link>}
      </nav>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "News", path: "/news" }])} />
    </div>
  );
}
