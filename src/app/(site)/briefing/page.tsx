import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { toViews, type MatchView } from "@/lib/esports/data";
import { dailySet } from "@/lib/training/daily";
import { utcDay } from "@/lib/training/stats";
import { LIVE_TOOLS } from "@/tools/registry";
import { BriefingSubjects, BriefingSection } from "./Subjects";

// Changes every day and depends on stored provider data, so it stays out of the index.
export const metadata: Metadata = pageMeta({ title: "Daily CS2 Briefing", description: "Today in CS2: official Valve updates, pro matches and results, new CS2Police tools and today's training drills.", path: "/briefing", noindex: true });
export const dynamic = "force-dynamic";

const day = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const vs = (m: MatchView) => (m.opponents.length === 2 ? `${m.opponents[0].name} vs ${m.opponents[1].name}` : m.name);

export default async function Briefing() {
  const now = Date.now();
  const [posts, upcomingRows, resultRows] = await Promise.all([
    db.sourceItem.findMany({ where: { feed: "steam_730" }, orderBy: { publishedAt: "desc" }, take: 5, select: { id: true, title: true, url: true, publishedAt: true } }).catch(() => []),
    db.esportsMatch.findMany({ where: { status: { in: ["not_started", "running"] }, scheduledAt: { gte: new Date(now - 3 * 3600_000), lte: new Date(now + 36 * 3600_000) } }, orderBy: { scheduledAt: "asc" }, take: 8 }).catch(() => []),
    db.esportsMatch.findMany({ where: { status: "finished", scheduledAt: { gte: new Date(now - 36 * 3600_000) } }, orderBy: { scheduledAt: "desc" }, take: 8 }).catch(() => []),
  ]);
  const [upcoming, results] = await Promise.all([toViews(upcomingRows), toViews(resultRows)]);
  const newTools = [...LIVE_TOOLS].sort((a, b) => b.updated.localeCompare(a.updated)).filter((t) => t.updated >= day(new Date(now - 7 * 86400_000))).slice(0, 6);
  const today = utcDay(now);
  const drills = dailySet(today);

  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Daily briefing" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{today} · UTC</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Daily CS2 Briefing</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">The short version of today in Counter-Strike 2. Official updates link to Valve&apos;s own posts; match data comes from PandaScore. Choose the subjects you want below; your choice is kept in this browser.</p>
        <p className="mt-3 text-sm"><Link className="text-blue-2 underline" href="/dashboard?tab=notifications">Get it by email or as a browser notification</Link> <span className="text-mute">· optional, once a day at your chosen hour, skipped on days with nothing new</span></p>
      </header>
      <BriefingSubjects />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <BriefingSection id="updates" title="Official CS2 updates">
          {posts.length ? <ul className="grid gap-2">{posts.map((p) => <li key={p.id}><a className="text-blue-2 underline" href={p.url} target="_blank" rel="noopener">{p.title}</a> <span className="text-mute">· {day(p.publishedAt)} · Valve</span></li>)}</ul> : <p className="text-mute">No official posts stored yet.</p>}
          <p className="mt-2 text-sm"><Link className="text-blue-2 underline" href="/patch-tracker">Patch tracker</Link> · <Link className="text-blue-2 underline" href="/news">Our plain-English summaries</Link></p>
        </BriefingSection>
        <BriefingSection id="fixtures" title="Pro matches in the next 36 hours">
          {upcoming.length ? <ul className="grid gap-1.5">{upcoming.map((m) => <li key={m.id}><span className="text-silver">{vs(m)}</span> <span className="text-mute">· {m.status === "running" ? "live now" : m.at ? `${m.at.slice(11, 16)} UTC ${m.at.slice(0, 10)}` : "time TBC"}{m.tournament.name ? ` · ${m.tournament.name}` : ""}</span></li>)}</ul> : <p className="text-mute">No fixtures stored for the next 36 hours.</p>}
          <p className="mt-2 text-sm"><Link className="text-blue-2 underline" href="/esports">Esports center</Link> · data: PandaScore</p>
        </BriefingSection>
        <BriefingSection id="results" title="Results from the last 36 hours">
          {results.length ? <ul className="grid gap-1.5">{results.map((m) => <li key={m.id}><span className="text-silver">{m.opponents.map((o) => `${o.name} ${o.score ?? "–"}`).join(" : ")}</span>{m.tournament.name ? <span className="text-mute"> · {m.tournament.name}</span> : null}</li>)}</ul> : <p className="text-mute">No results stored for the last 36 hours.</p>}
        </BriefingSection>
        <BriefingSection id="training" title="Today's training">
          <ul className="grid gap-1.5">{drills.map((c) => <li key={c.id}><Link className="text-blue-2 underline" href={c.href}>{c.title}</Link> <span className="text-mute">· {c.goal.normal}</span></li>)}</ul>
          <p className="mt-2 text-sm text-mute">The same four drills for everyone today; your own history is on the <Link className="text-blue-2 underline" href="/training">Training Academy</Link>.</p>
        </BriefingSection>
        <BriefingSection id="tools" title="New and updated on CS2Police">
          {newTools.length ? <ul className="grid gap-1.5">{newTools.map((t) => <li key={t.slug}><Link className="text-blue-2 underline" href={`/${t.slug}`}>{t.name}</Link> <span className="text-mute">· {t.updated}</span></li>)}</ul> : <p className="text-mute">No tool changes this week.</p>}
        </BriefingSection>
        <BriefingSection id="prices" title="Skin price changes">
          <p className="text-mute">Day-over-day price changes are not shown yet: we only keep current reference prices, not their history, and we will not invent movements. Check current estimates in the <Link className="text-blue-2 underline" href="/cs2-inventory-value">inventory value</Link> tool.</p>
        </BriefingSection>
      </div>
    </div>
  );
}
