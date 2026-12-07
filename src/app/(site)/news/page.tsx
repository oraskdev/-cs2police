import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { publishedNews } from "@/lib/content";

export const revalidate = 300;
export const metadata = pageMeta({ title: "CS2 News & Patch Notes Explained in Plain English", description: "Counter-Strike 2 updates summarised from Valve’s official posts: what changed and what it means for players, always linked to the original source.", path: "/news" });

export default async function NewsIndex() {
  const items = await publishedNews(200);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "News" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">News</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 news and patch notes</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Summaries of official Counter-Strike 2 announcements. Every article is based on a Valve post, links to it, and is reviewed before it is published. Corrections are recorded.</p>
        <p className="mt-3 flex flex-wrap gap-3 text-sm"><Link href="/patch-tracker" className="text-blue-2 underline underline-offset-4">Patch tracker (raw official posts)</Link><a href="/news/rss.xml" className="text-blue-2 underline underline-offset-4">RSS feed</a></p>
      </header>
      {items.length === 0 ? (
        <p className="panel mt-8 p-6 text-mute">No reviewed articles have been published yet. We do not publish unreviewed or invented news. Until then, the <Link href="/patch-tracker" className="text-blue-2 underline underline-offset-4">patch tracker</Link> lists Valve’s official posts as they appear.</p>
      ) : (
        <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((n) => (
            <Link key={n.id} href={`/news/${n.slug}`} prefetch={false} className="panel panel-hover p-5">
              <time className="mono text-xs text-dim" dateTime={(n.publishedAt ?? n.createdAt).toISOString()}>{(n.publishedAt ?? n.createdAt).toISOString().slice(0, 10)}</time>
              <span className="display mt-1 block text-lg font-semibold">{n.title}</span>
              <span className="mt-1 block text-sm text-mute">{n.description}</span>
            </Link>
          ))}
        </div>
      )}
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "News", path: "/news" }])} />
    </div>
  );
}
