import { chromeStoreUrl } from "@/lib/chrome-store";
import Link from "next/link";
import { Suspense } from "react";
import { adminPage } from "@/lib/admin";
import { integrationStatus } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { db } from "@/lib/db";
import { campaigns, channels, fmtPct, funnel, parseRange, probeOwn, rangeQuery, signupsByChannel, summary } from "@/lib/admin/analytics";
import { Card, Empty, Kpi, PageHead } from "@/components/admin/ui";
import { RangeBar } from "@/components/admin/analytics/RangeBar";
import { BarTable, FunnelTable, Note } from "@/components/admin/analytics/charts";

export const metadata = { title: "Growth & channels" };

type Dist = { name: string; state: "configured" | "not configured"; detail: string };

async function Distribution() {
  const integ = integrationStatus();
  const [discordFlag, telegramFlag, rss, manifest, sw, embed] = await Promise.all([getSetting("flag.discord"), getSetting("flag.telegram"), probeOwn("/news/rss.xml"), probeOwn("/manifest.webmanifest"), probeOwn("/sw.js"), probeOwn("/embed")]);
  const discordCreds = integ.DISCORD_BOT_TOKEN === "configured" && integ.DISCORD_PUBLIC_KEY === "configured";
  const http = (p: { status: number | null; error?: string }) => (p.status ? `HTTP ${p.status}` : p.error ?? "no response");
  const rows: Dist[] = [
    { name: "Discord", state: discordCreds && discordFlag ? "configured" : "not configured", detail: `Credentials (DISCORD_BOT_TOKEN + DISCORD_PUBLIC_KEY): ${discordCreds ? "configured" : "missing"} · flag.discord: ${discordFlag ? "on" : "off"}` },
    { name: "Telegram", state: integ.TELEGRAM_BOT_TOKEN === "configured" && telegramFlag ? "configured" : "not configured", detail: `Credential (TELEGRAM_BOT_TOKEN): ${integ.TELEGRAM_BOT_TOKEN} · flag.telegram: ${telegramFlag ? "on" : "off"}` },
    { name: "Browser extension", state: chromeStoreUrl() ? "configured" : "not configured", detail: "The install button at /chrome-extension uses the published Chrome Web Store listing. The toolbar shows reward progress and links to the full dashboard." },
    { name: "Embeds", state: embed.ok ? "configured" : "not configured", detail: `Self-check of /embed: ${http(embed)}. Embed traffic is attributed when links carry utm_medium=embed.` },
    { name: "RSS feed", state: rss.ok ? "configured" : "not configured", detail: `Self-check of /news/rss.xml: ${http(rss)}` },
    { name: "PWA (installable app)", state: manifest.ok && sw.ok ? "configured" : "not configured", detail: `Self-check of /manifest.webmanifest: ${http(manifest)} · /sw.js: ${http(sw)}` },
  ];
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Distribution integration status</caption>
        <thead><tr><th scope="col">Channel</th><th scope="col">Status</th><th scope="col">Basis</th></tr></thead>
        <tbody>{rows.map((d) => <tr key={d.name}><td className="font-semibold">{d.name}</td><td><span className={`badge ${d.state === "configured" ? "badge-ok" : ""}`}>{d.state}</span></td><td className="text-mute">{d.detail}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export default async function GrowthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("analytics.read");
  const r = parseRange(await searchParams);
  const q = rangeQuery(r);
  const range = { gte: r.cur.start, lt: r.cur.end };
  const [sum, camp, chan, signupChan, signups, ordersCreated, ordersConfirmed] = await Promise.all([
    summary(r.cur, r), campaigns(r.cur, r), channels(r.cur, r), signupsByChannel(r.cur),
    db.user.count({ where: { createdAt: range } }),
    db.order.count({ where: { createdAt: range } }),
    db.order.count({ where: { createdAt: range, OR: [{ status: "CONFIRMED" }, { confirmedAt: { not: null } }] } }),
  ]);
  const drop = funnel([
    { label: "Visitors", count: sum.visitors, note: "per-day unique visitor hashes, summed" },
    { label: "Registrations", count: signups, note: "accounts created in the period" },
    { label: "Orders created", count: ordersCreated },
    { label: "Orders confirmed", count: ordersConfirmed, note: "of the orders created in the period" },
  ]);
  const biggest = drop.slice(1).filter((s) => s.fromPrev !== null).sort((a, b) => (a.fromPrev ?? 1) - (b.fromPrev ?? 1))[0];
  return (
    <>
      <PageHead title="Growth & channels" lead="Where visitors come from and where they drop off, from first-party data only." />
      <RangeBar r={r} action="/admin/growth" />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Visitors" value={sum.visitors} href={`/admin/analytics/landing${q}`} sub="Per-day uniques, summed" />
        <Kpi label="Registrations" value={signups} href={`/admin/users?new=${r.days}`} sub={`In the selected ${r.days} day${r.days === 1 ? "" : "s"}`} />
        <Kpi label="UTM campaigns seen" value={camp.length} href={`/admin/analytics/utm${q}`} sub="Distinct source / medium / campaign" />
        <Kpi label="Confirmed orders" value={ordersConfirmed} href="/admin/finance/orders?status=CONFIRMED" sub="Of orders created in the period" />
      </div>

      <div className="mt-4 grid gap-4">
        <Card title="UTM campaigns: visitors → sign-ups → confirmed orders" actions={<Link className="text-xs font-semibold text-blue-2" href={`/admin/analytics/utm${q}`}>Traffic drilldown →</Link>}>
          {camp.length === 0 ? <Empty>No UTM-tagged visits, sign-ups or orders in this period.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">UTM campaign performance</caption>
                <thead><tr><th scope="col">Source</th><th scope="col">Medium</th><th scope="col">Campaign</th><th scope="col" className="text-right">Visitors</th><th scope="col" className="text-right">Sign-ups</th><th scope="col" className="text-right">Visitor → sign-up</th><th scope="col" className="text-right">Confirmed orders</th><th scope="col" className="text-right">Sign-up → order</th></tr></thead>
                <tbody>{camp.map((c, i) => <tr key={i}><td className="break-words">{c.source}</td><td>{c.medium}</td><td className="break-words">{c.campaign}</td><td className="mono text-right">{c.visitors.toLocaleString("en-US")}</td><td className="mono text-right">{c.signups.toLocaleString("en-US")}</td><td className="mono text-right">{fmtPct(c.signupRate)}</td><td className="mono text-right">{c.orders.toLocaleString("en-US")}</td><td className="mono text-right">{fmtPct(c.orderRate)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <Note>Visitors: page views tagged with the campaign. Sign-ups: accounts whose stored first-touch UTM matches and that were created in the period. Confirmed orders: orders confirmed in the period by users with that first-touch UTM. “—” means the rate has no denominator. Visitors are anonymous, so the steps are matched by campaign, not by person.</Note>
        </Card>

        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Channel health: visitors by channel">
            <BarTable caption="Visitors by acquisition channel" rows={chan.map((c) => ({ label: c.channel, value: c.visitors, sub: `${fmtPct(c.share)} of visitors` }))} labelHead="Channel" valueHead="Visitors" empty="No page views recorded in this period." />
            <Note>Channel of each visitor-day’s first page view, classified with the same rules used at sign-up (UTM medium first, then identifiable AI referrers, search engines, social hosts, other referrals, direct).</Note>
          </Card>
          <Card title="Sign-ups by acquisition channel">
            <BarTable caption="Sign-ups by acquisition channel" rows={signupChan.map((c) => ({ label: c.channel, value: c.n }))} labelHead="Channel" valueHead="Sign-ups" empty="No accounts were created in this period." />
            <Note>From the channel stored on the account at registration.</Note>
          </Card>
        </div>

        <Card title="Conversion drop-off summary">
          <FunnelTable caption="Conversion drop-off" rows={drop} />
          <p className="mt-3 text-sm text-mute" role="status">
            {biggest ? <>Largest drop-off: <strong className="text-silver">{biggest.label}</strong> — {fmtPct(biggest.fromPrev)} of the previous step continued ({biggest.dropPrev?.toLocaleString("en-US")} lost).</> : "Not enough data in this period to identify a drop-off."}
          </p>
          <Note>Steps are period totals, not a tracked cohort: visitors are anonymous until they sign in. See the <Link className="text-blue-2 underline" href={`/admin/analytics${q}`}>report and checkout funnels</Link> for step-level detail.</Note>
        </Card>

        <Card title="Distribution integrations">
          <Suspense fallback={<p className="text-sm text-mute" role="status">Checking integrations…</p>}><Distribution /></Suspense>
          <Note>“Configured” means credentials and the feature flag are both present, or — for built-in surfaces — that the endpoint answered a self-check just now. It does not measure reach. Change flags in <Link className="text-blue-2 underline" href="/admin/settings">Settings</Link>.</Note>
        </Card>
      </div>
    </>
  );
}
