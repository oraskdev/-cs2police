import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { growthReport } from "@/lib/seo-growth-data";
import { Card, Empty, PageHead, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Growth intelligence" };
export const dynamic = "force-dynamic";

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const n = (x: number) => x.toLocaleString("en-US");
const P = ({ p }: { p: string }) => <a href={p} target="_blank" rel="noreferrer" className="mono break-all text-blue-2 underline underline-offset-2">{p}</a>;

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead><tr className="text-xs uppercase tracking-wider text-dim">{head.map((h, i) => <th key={h} className={`py-2 pr-3 font-semibold ${i > 0 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`py-2 pr-3 align-top ${j > 0 ? "mono text-right" : "min-w-0"}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default async function GrowthPage({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  await adminPage("analytics.read");
  const sp = await searchParams;
  const r = await growthReport({ force: sp.refresh === "1" });
  const g = r.gsc && !("error" in r.gsc) ? r.gsc : null;

  return (
    <>
      <PageHead
        title="Growth intelligence"
        lead="Opportunities computed only from Search Console's own numbers and from on-site search events. Nothing is estimated or projected; act on what is useful to players, not on the numbers alone."
        actions={<div className="flex flex-wrap gap-2"><Link href="/admin/seo/growth?refresh=1" className="btn btn-ghost btn-sm">Refresh from Google</Link><Link href="/admin/seo/changes" className="btn btn-ghost btn-sm">SEO changes</Link><Link href="/admin/seo/autopilot" className="btn btn-ghost btn-sm">Autopilot</Link></div>}
      />
      {!r.gsc && <Card title="Search Console"><Empty>Search Console is not configured, so only on-site search data is shown.</Empty></Card>}
      {r.gsc && "error" in r.gsc && <Card title="Search Console"><p className="text-sm text-danger">Search Console request failed: {r.gsc.error}</p></Card>}
      {g && <p className="mb-4 text-xs text-dim">Search Console data fetched {fmtDT(new Date(g.fetchedAt))} (cached for 6 hours). Last 28 days: {g.windows.cur[0]} → {g.windows.cur[1]}; previous: {g.windows.prev[0]} → {g.windows.prev[1]}. Recent 7 days compared with the 21 days before.</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        {g && <>
          <Card title={`Emerging queries (${g.emerging.length})`}>
            <p className="mb-2 text-xs text-dim">New in the last 7 days, or at least 3× the earlier daily impression rate.</p>
            <Table head={["Query", "Impr. 7d", "Earlier 21d", "Pos."]} empty="No query is growing that fast right now." rows={g.emerging.map((q) => [q.query, n(q.impressions), q.earlierImpressions ? n(q.earlierImpressions) : "new", q.position.toFixed(1)])} />
          </Card>
          <Card title={`Positions 11–30 (${g.band.length})`}>
            <p className="mb-2 text-xs text-dim">Query and page pairs on result pages 2–3, most impressions first. Improving the page for the searcher's intent is the lever here.</p>
            <Table head={["Query → page", "Impr.", "Clicks", "Pos."]} empty="No query sits in positions 11–30 with enough impressions." rows={g.band.map((q) => [<span key="q" className="grid"><span>{q.query}</span><P p={q.path} /></span>, n(q.impressions), n(q.clicks), q.position.toFixed(1)])} />
          </Card>
          <Card title={`Declining pages (${g.declining.length})`}>
            <p className="mb-2 text-xs text-dim">At least 30% fewer clicks (from 5+) or 40% fewer impressions (from 100+) than the previous 28 days.</p>
            <Table head={["Page", "Impr. before → now", "Clicks before → now"]} empty="No page declined that much." rows={g.declining.map((d) => [<P key="p" p={d.path} />, `${n(d.before.impressions)} → ${n(d.after.impressions)}`, `${n(d.before.clicks)} → ${n(d.after.clicks)}`])} />
          </Card>
          <Card title={`Missing content (${g.gaps.length})`}>
            <p className="mb-2 text-xs text-dim">Searches that show us beyond position 20 where no page title covers the query. Candidates for a genuinely useful page or section, not for thin pages.</p>
            <Table head={["Query", "Impr.", "Best pos.", "Best page"]} empty="No content gaps with 10+ impressions." rows={g.gaps.map((q) => [q.query, n(q.totalImpr), q.position.toFixed(1), <P key="p" p={q.path} />])} />
          </Card>
          <Card title={`Internal link opportunities (${g.links.length})`}>
            <p className="mb-2 text-xs text-dim">Pages earning impressions at positions 5–30 with two or fewer contextual links from other pages (navigation and footer excluded). Suggested sources share words with the page's top query.</p>
            <Table head={["Page (top query)", "Inlinks", "Impr.", "Link from"]} empty="Every ranking page already has contextual links, or the live audit has not collected links yet." rows={g.links.map((l) => [<span key="p" className="grid"><P p={l.path} /><span className="text-xs text-dim">{l.topQuery ?? "—"}</span></span>, l.inlinks, n(l.impressions), <span key="s" className="grid gap-0.5 text-left">{l.sources.length ? l.sources.map((s) => <P key={s} p={s} />) : <span className="text-dim">—</span>}</span>])} />
          </Card>
          <Card title="Mobile vs desktop">
            {g.devices.issues.length ? <ul className="mb-2 grid gap-1 text-sm text-warn">{g.devices.issues.map((i) => <li key={i}>{i}</li>)}</ul> : <p className="mb-2 text-xs text-dim">No device gap above the thresholds (3 positions, or mobile CTR below 60% of desktop, with 50+ impressions each).</p>}
            <Table head={["Device", "Impr.", "Clicks", "CTR", "Pos."]} empty="No device data yet." rows={g.devices.rows.map((d) => [d.device.toLowerCase(), n(d.impressions), n(d.clicks), pct(d.ctr), d.position.toFixed(1)])} />
          </Card>
          <Card title="Most-found pages in Google">
            <Table head={["Page", "Impr.", "Clicks", "CTR", "Pos."]} empty="No page has impressions yet." rows={g.topPages.map((p) => [<P key="p" p={p.path} />, n(p.impressions), n(p.clicks), pct(p.ctr), p.position.toFixed(1)])} />
          </Card>
        </>}
        <Card title={`On-site searches, 28 days (${n(r.site.total)})`}>
          <div className="grid gap-4 md:grid-cols-2">
            <div><h3 className="mb-1 text-sm font-semibold">Most searched</h3><Table head={["Term", "Searches"]} empty="No searches recorded." rows={r.site.top.map((s) => [s.q, n(s.n)])} /></div>
            <div><h3 className="mb-1 text-sm font-semibold">No results</h3><Table head={["Term", "Empty"]} empty="Every search found something." rows={r.site.noResults.map((s) => [s.q, n(s.empty)])} /></div>
          </div>
        </Card>
      </div>
    </>
  );
}
