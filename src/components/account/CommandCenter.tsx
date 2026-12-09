import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { db } from "@/lib/db";
import { getLayout, SHORTCUTS, SOURCE_LABEL, WIDGETS, type Layout, type WidgetId } from "@/lib/command-center";
import { listNotifications, listSavedConfigs } from "@/lib/account";
import { aggregate } from "@/lib/match-review";
import { getSummary } from "@/lib/training/server";
import { personalBests, streaks, trainingDays, utcDay, weeklyGoalProgress } from "@/lib/training/stats";
import { dailySet } from "@/lib/training/daily";
import { ACHIEVEMENTS } from "@/lib/training/achievements";
import { KIND_LABEL, KIND_UNIT } from "@/lib/training/kinds";
import { listFavorites, favoritesCatalog } from "@/lib/favorites";
import { toViews } from "@/lib/esports/data";
import { fmtUsd } from "@/tools/inventory/shared";
import { LayoutEditor } from "./LayoutEditor";
import { RecentToolsWidget } from "./RecentToolsWidget";

type U = { id: string; steamId: string; personaName: string; avatarUrl: string | null; createdAt: Date };
const fmtD = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const A = ({ href, children }: { href: string; children: ReactNode }) => <Link className="text-blue-2 underline underline-offset-2" href={href}>{children}</Link>;

function Card({ id, children }: { id: WidgetId; children: ReactNode }) {
  const w = WIDGETS.find((x) => x.id === id)!;
  return (
    <section className="panel min-w-0 p-4" aria-labelledby={`w-${id}`} data-widget={id}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={`w-${id}`} className="font-bold text-silver">{w.title}</h3>
        <span className="badge shrink-0 !text-[.65rem]">{SOURCE_LABEL[w.source]}</span>
      </div>
      <div className="mt-3 text-sm text-[#cdd8ea]">{children}</div>
    </section>
  );
}
const Muted = ({ children }: { children: ReactNode }) => <p className="text-mute">{children}</p>;

async function Widget({ id, user, layout }: { id: WidgetId; user: U; layout: Layout }) {
  switch (id) {
    case "profile":
      return <Card id={id}><p className="font-semibold text-silver">{user.personaName}</p><p className="mono text-xs text-mute">{user.steamId}</p><p className="mt-1 text-mute">Member since {fmtD(user.createdAt)}</p><p className="mt-2"><a className="text-blue-2 underline" href={`https://steamcommunity.com/profiles/${user.steamId}`} target="_blank" rel="noopener nofollow">Steam profile</a> · <A href={`/steam-profile-checker?q=${user.steamId}`}>Check public bans</A></p></Card>;
    case "launch": {
      const list = SHORTCUTS.filter((s) => layout.shortcuts.includes(s.id));
      return <Card id={id}>{list.length ? <div className="flex flex-wrap gap-2">{list.map((s) => s.external ? <a key={s.id} className="btn btn-ghost btn-sm" href={s.href} rel="noopener nofollow" target={s.href.startsWith("http") ? "_blank" : undefined}>{s.label}</a> : <Link key={s.id} className="btn btn-ghost btn-sm" href={s.href}>{s.label}</Link>)}</div> : <Muted>No shortcuts pinned. Choose some under “Customise”.</Muted>}</Card>;
    }
    case "daily": {
      const set = dailySet(utcDay(Date.now()));
      return <Card id={id}><ul className="grid gap-1.5">{set.map((c) => <li key={c.id}><A href={c.href}>{c.title}</A></li>)}</ul><p className="mt-2"><A href="/training">Open the Training Academy</A></p></Card>;
    }
    case "training":
    case "achievements": {
      const s = await getSummary(user.id);
      if (id === "achievements") {
        return <Card id={id}>{s.achievements.length ? <ul className="grid gap-1">{s.achievements.map((a) => <li key={a.key}>🏅 {ACHIEVEMENTS.find((x) => x.key === a.key)?.title ?? a.key} <span className="text-mute">· {fmtD(a.unlockedAt)}</span></li>)}</ul> : <Muted>None yet. Achievements come from practice only.</Muted>}</Card>;
      }
      if (!s.records.length) return <Card id={id}><Muted>No training results saved yet. <A href="/training">Start today&apos;s drills</A>.</Muted></Card>;
      const today = utcDay(Date.now());
      const st = streaks(trainingDays(s.records), today);
      const wk = weeklyGoalProgress(s.records, today, s.profile.weeklyGoal);
      return (
        <Card id={id}>
          <p>Streak <strong className="text-silver">{st.current}</strong> days (best {st.longest}) · this week {wk.done}/{wk.goal} sessions</p>
          <div className="mt-2 h-1.5 rounded bg-white/10"><div className="h-1.5 rounded bg-blue" style={{ width: `${Math.min(100, wk.pct)}%` }} /></div>
          <ul className="mt-3 grid gap-1">{personalBests(s.records).map((p) => <li key={p.kind}>{KIND_LABEL[p.kind]}: <strong className="text-silver">{Math.round(p.best * 10) / 10} {KIND_UNIT[p.kind]}</strong> <span className="text-mute">best of {p.sessions}</span></li>)}</ul>
        </Card>
      );
    }
    case "matches": {
      const rows = await db.matchRecord.findMany({ where: { userId: user.id }, orderBy: { playedAt: "desc" }, take: 20 });
      if (!rows.length) return <Card id={id}><Muted>No matches recorded. Add them in <A href="/match-review">Match Review</A>; we never guess statistics.</Muted></Card>;
      const a = aggregate(rows);
      return <Card id={id}><p>Last {a.matches} matches: <strong className="text-silver">{a.wins}-{a.losses}{a.ties ? `-${a.ties}` : ""}</strong>{a.winRate !== null ? ` (${Math.round(a.winRate)}% wins)` : ""}</p><p className="mt-1">K/D {a.kd ?? "—"} · ADR {a.adr ?? "—"} · KAST {a.kast !== null ? `${a.kast}%` : "—"}</p><p className="mt-2"><A href="/match-review">Review and ask the coach</A></p></Card>;
    }
    case "ratings":
      return <Card id={id}><p>Premier: <strong className="text-silver">{layout.premierRating ?? "—"}</strong> · FACEIT Elo: <strong className="text-silver">{layout.faceitElo ?? "—"}</strong></p><p className="mt-2 text-mute">Valve publishes no Premier rating API, and FACEIT data needs your authorisation, so these are numbers you typed in under “Customise”. They are never shown to anyone else.</p></Card>;
    case "inventory": {
      const snap = await db.inventorySnapshot.findUnique({ where: { steamId: user.steamId } });
      if (!snap) return <Card id={id}><Muted>No inventory estimate yet. <A href={`/cs2-inventory-value?q=${user.steamId}`}>Estimate it now</A> (your inventory must be public).</Muted></Card>;
      return <Card id={id}><p className="display text-2xl font-bold text-silver">{fmtUsd(snap.totalUsdCents)}</p><p className="text-mute">{snap.pricedCount} of {snap.itemCount} items priced · prices as of {fmtD(snap.priceAsOf)}</p><p className="mt-2 text-mute">Estimate from reference prices, not an offer. Value history is not recorded yet.</p><p className="mt-1"><A href={`/cs2-inventory-value?q=${user.steamId}`}>Refresh estimate</A></p></Card>;
    }
    case "configs": {
      const c = (await listSavedConfigs(user.id)).slice(0, 5);
      return <Card id={id}>{c.length ? <ul className="grid gap-1">{c.map((x) => <li key={x.id} className="truncate">{x.name} <span className="text-mute">· v{x.version}</span></li>)}</ul> : <Muted>Nothing saved yet.</Muted>}<p className="mt-2"><A href="/vault">Open the Config Vault</A></p></Card>;
    }
    case "favorites": {
      const [f, cat] = [await listFavorites(user.id), favoritesCatalog()];
      const tools = f.filter((x) => x.kind === "tool" && cat.tools[x.ref]).slice(0, 8);
      const maps = f.filter((x) => x.kind === "map" && cat.maps[x.ref]);
      if (!tools.length && !maps.length) return <Card id={id}><Muted>Star tools and maps with ☆ to pin them here.</Muted></Card>;
      return <Card id={id}><div className="flex flex-wrap gap-2">{tools.map((t) => <Link key={t.ref} className="btn btn-ghost btn-sm" href={`/${t.ref}`}>{cat.tools[t.ref].name}</Link>)}{maps.map((m) => <Link key={m.ref} className="btn btn-ghost btn-sm" href={`/maps/${m.ref}`}>{cat.maps[m.ref].name}</Link>)}</div></Card>;
    }
    case "recent":
      return <Card id={id}><RecentToolsWidget names={Object.fromEntries(Object.entries(favoritesCatalog().tools).map(([k, v]) => [k, v.name]))} /></Card>;
    case "esports": {
      const rows = await db.esportsMatch.findMany({ where: { status: { in: ["not_started", "running"] }, scheduledAt: { gte: new Date(Date.now() - 3 * 3600_000) } }, orderBy: { scheduledAt: "asc" }, take: 5 }).catch(() => []);
      if (!rows.length) return <Card id={id}><Muted>No upcoming matches stored yet. <A href="/esports">Esports center</A></Muted></Card>;
      const v = await toViews(rows);
      return <Card id={id}><ul className="grid gap-1.5">{v.map((m) => <li key={m.id}><span className="text-silver">{m.opponents.length === 2 ? `${m.opponents[0].name} vs ${m.opponents[1].name}` : m.name}</span> <span className="text-mute">· {m.status === "running" ? "live" : m.at ? new Date(m.at).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "time TBC"}</span></li>)}</ul><p className="mt-2"><A href="/esports">Full schedule</A></p></Card>;
    }
    case "notifications": {
      const n = (await listNotifications(user.id, 5));
      return <Card id={id}>{n.length ? <ul className="grid gap-1">{n.map((x) => <li key={x.id} className={x.read ? "text-mute" : "text-silver"}>{x.subject}</li>)}</ul> : <Muted>No notifications.</Muted>}<p className="mt-2"><A href="/dashboard?tab=notifications">All notifications</A></p></Card>;
    }
  }
}

export async function CommandCenter({ user }: { user: U }) {
  const layout = await getLayout(user.id);
  const visible = layout.order.filter((id) => !layout.hidden.includes(id));
  return (
    <div className="grid gap-4">
      <LayoutEditor initial={layout} widgets={WIDGETS.map((w) => ({ id: w.id, title: w.title }))} shortcuts={SHORTCUTS.map((s) => ({ id: s.id, label: s.label }))} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((id) => (
          <Suspense key={id} fallback={<section className="panel p-4 text-sm text-mute">Loading…</section>}>
            <Widget id={id} user={user} layout={layout} />
          </Suspense>
        ))}
      </div>
      {!visible.length && <p className="text-mute">All widgets are hidden. Use “Customise” to show some.</p>}
    </div>
  );
}
