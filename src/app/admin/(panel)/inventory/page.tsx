import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { flag } from "@/lib/settings";
import { REMOVAL_SUBJECT_PREFIX, inventoryAdminStats } from "@/lib/inventory";
import { countryName } from "@/content/countries";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT, usd } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Inventory & leaderboard" };

/** A figure with no underlying record list (so it is not a link). */
function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="panel p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
      <p className="mono mt-1 break-words text-2xl font-bold text-silver">{value}</p>
      {sub && <p className="mt-1 text-xs text-dim">{sub}</p>}
    </div>
  );
}

function age(d: Date | null): string {
  if (!d) return "Never loaded";
  const min = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));
  return min < 60 ? `${min} min` : min < 2880 ? `${(min / 60).toFixed(1)} h` : `${Math.round(min / 1440)} days`;
}

const JOBS = ["prices.refresh", "inventory.leaderboard_refresh", "inventory.discover"] as const;
const nf = (n: number) => n.toLocaleString("en-US");

export default async function InventoryAdmin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("tools.manage");
  const sp = await searchParams;
  const lp = listParams(sp, 50);
  const show = typeof sp.show === "string" && ["visible", "hidden"].includes(sp.show) ? sp.show : "";
  const where: Prisma.InventoryLeaderboardEntryWhereInput = {
    ...(show === "visible" ? { hiddenAt: null } : show === "hidden" ? { hiddenAt: { not: null } } : {}),
    ...(lp.q ? { OR: [{ personaName: { contains: lp.q, mode: "insensitive" } }, { steamId: { contains: lp.q } }, ...(/^[a-zA-Z]{2}$/.test(lp.q) ? [{ country: lp.q.toUpperCase() }] : [])] } : {}),
  };
  const [stats, on, discoveryOn, entries, total, schedules, requests, exclusions, seeds] = await Promise.all([
    inventoryAdminStats(),
    flag("flag.inventory_lookup"),
    flag("flag.inventory_discovery"),
    db.inventoryLeaderboardEntry.findMany({ where, orderBy: [{ totalUsdCents: "desc" }, { id: "asc" }], skip: lp.skip, take: lp.take }),
    db.inventoryLeaderboardEntry.count({ where }),
    db.jobSchedule.findMany({ where: { type: { in: [...JOBS] } } }),
    db.ticket.findMany({ where: { subject: { startsWith: REMOVAL_SUBJECT_PREFIX }, status: { not: "CLOSED" } }, orderBy: { createdAt: "asc" }, take: 50, include: { messages: { orderBy: { createdAt: "asc" }, take: 1 } } }),
    db.inventoryExclusion.findMany({ where: lp.q && /^\d{5,17}$/.test(lp.q) ? { steamId: { contains: lp.q } } : {}, orderBy: { createdAt: "desc" }, take: 100 }),
    db.inventoryCrawlQueue.findMany({ where: { seed: true }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const sched = (t: string) => schedules.find((s) => s.type === t);
  const st = stats.state, L = stats.limits;
  const backingOff = !!st.nextAllowedAt && Date.parse(st.nextAllowedAt) > Date.now();
  const off = !on ? "flag.inventory_lookup is off" : undefined;
  return (
    <>
      <PageHead title="Inventory & leaderboard" lead="Price data, cached valuations, the public leaderboard and the discovery crawl. The board lists Steam accounts whose profile and CS2 inventory are public; excluded accounts are never listed, crawled or re-added."
        actions={<>
          <ActionButton small label="Refresh prices now" url="/api/admin/inventory/refresh?j=prices" payload={{ job: "prices" }} confirm="Queues the prices.refresh job now (at most once per minute). It makes one request to Skinport." successText="Price refresh queued" disabled={!on} disabledReason={off} />
          <ActionButton small label="Refresh leaderboard now" url="/api/admin/inventory/refresh?j=leaderboard" payload={{ job: "leaderboard" }} confirm="Queues the inventory.leaderboard_refresh job now (at most once per minute). It re-values listed accounts one at a time under the daily cap." successText="Leaderboard refresh queued" disabled={!on} disabledReason={off} />
          <ActionButton small label="Run discovery now" url="/api/admin/inventory/refresh?j=discover" payload={{ job: "discover" }} confirm="Queues the inventory.discover job now (at most once per minute). It keeps to the per-run cap, the delay, the daily cap and any 429 backoff." successText="Discovery queued" disabled={!on || !discoveryOn} disabledReason={off ?? "Discovery is paused (flag.inventory_discovery)"} />
        </>} />
      {!on && <p className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(251,191,36,.07)] p-3 text-sm text-[#fde68a]">The inventory tools are switched off (flag.inventory_lookup). The public API and leaderboard pages return 404 and the jobs make no outbound requests. <Link className="underline" href="/admin/settings">Settings &amp; flags</Link></p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Leaderboard entries" value={stats.entries} href="/admin/inventory?show=visible#entries" sub="Visible on the public boards" />
        <Kpi label="Hidden entries" value={stats.hidden} href="/admin/inventory?show=hidden#entries" sub="Hidden by staff" />
        <Fact label="Snapshots cached" value={nf(stats.snapshots)} sub="Valuations kept for 6 hours per SteamID" />
        <Fact label="Priced items in DB" value={nf(stats.pricedItems)} sub="Rows from the Skinport price list" />
        <Fact label="Price data age" value={age(stats.priceAsOf)} sub={stats.priceAsOf ? `${fmtDT(stats.priceAsOf)}${stats.pricesStale ? " — stale (over 6 h)" : ""}` : "The price job has not completed yet"} />
      </div>

      <h2 className="display mb-2 text-lg font-semibold">Discovery crawl</h2>
      <p className="mb-3 text-sm text-mute">
        Status: {discoveryOn ? <span className="badge badge-ok">Running on schedule</span> : <span className="badge badge-warn">Paused</span>}{" "}
        {backingOff && <span className="badge badge-danger">Backing off until {fmtDT(st.nextAllowedAt)}</span>}{" "}
        Pause or resume with <span className="mono">flag.inventory_discovery</span> in <Link className="text-blue-2 underline" href="/admin/settings">Settings &amp; flags</Link>.
        {stats.queue.total === 0 && <strong className="ml-1 text-silver">No seed accounts exist, so the discovery job does nothing. Add seeds below, or wait for the first lookups through the inventory tools.</strong>}
      </p>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Fact label="Queue pending" value={nf(stats.queue.pending)} sub={`${nf(stats.queue.total)} rows in total (cap ${nf(L.queueCap)}); ${nf(stats.queue.error)} gave up after errors`} />
        <Fact label="Valued today" value={nf(st.valued)} sub="Inventories valued by the jobs (UTC day)" />
        <Fact label="Private skipped today" value={nf(st.privateSkipped)} sub={`${nf(stats.queue.private)} queue rows marked private in total`} />
        <Fact label="Steam requests today" value={`${nf(st.requests)} / ${nf(L.dailyCap)}`} sub="Inventory, friend-list and profile requests by the jobs" />
        <Fact label="Last 429 from Steam" value={st.last429At ? fmtDT(st.last429At) : "None recorded"} sub={backingOff ? `Backoff until ${fmtDT(st.nextAllowedAt)} (step ${st.backoffStep})` : st.lastRunAt ? `Last job run ${fmtDT(st.lastRunAt)}` : "No job run recorded yet"} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Limits" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/settings">Change in Settings →</Link>}>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-dim">Minimum value to be listed</dt><dd className="mono">{usd(L.minValueCents)} <span className="text-dim">inventory.min_value_cents</span></dd></div>
            <div><dt className="text-xs text-dim">Maximum depth</dt><dd className="mono">{L.maxDepth} <span className="text-dim">inventory.crawl_max_depth</span></dd></div>
            <div><dt className="text-xs text-dim">Accounts per run</dt><dd className="mono">{L.perRun} <span className="text-dim">inventory.crawl_per_run</span></dd></div>
            <div><dt className="text-xs text-dim">Delay between Steam requests</dt><dd className="mono">{L.delayMs} ms <span className="text-dim">inventory.crawl_delay_ms</span></dd></div>
            <div><dt className="text-xs text-dim">Daily Steam request cap</dt><dd className="mono">{nf(L.dailyCap)} <span className="text-dim">inventory.crawl_daily_cap</span></dd></div>
            <div><dt className="text-xs text-dim">Queue size cap</dt><dd className="mono">{nf(L.queueCap)} <span className="text-dim">inventory.crawl_queue_cap</span></dd></div>
          </dl>
          <p className="mt-2 text-xs text-dim">A 429 from Steam stops the run at once and blocks discovery and refresh for 15 minutes, doubling on each further 429 up to 24 hours. The cap and backoff are shared by both jobs.</p>
        </Card>
        <Card title={`Seed accounts (${nf(stats.seeds)})`} actions={<ActionButton small tone="primary" label="Add seed accounts" url="/api/admin/inventory/seeds" confirm="SteamID64s or steamcommunity.com/profiles/… links, separated by spaces, commas or new lines (max 500). Each must be a valid individual SteamID64. Excluded accounts are skipped. Recorded in the audit log." fields={[{ name: "steamIds", label: "SteamID64s", type: "textarea", required: true, placeholder: "7656119…" }]} successText="Seeds added" />}>
          {seeds.length === 0 ? <Empty>No seed accounts were added by staff. Accounts valued through the inventory tools are queued automatically.</Empty> : (
            <div className="table-wrap max-h-64 overflow-y-auto"><table className="table"><caption className="sr-only">Seed accounts</caption><thead><tr><th scope="col">SteamID64</th><th scope="col">Status</th><th scope="col">Added</th></tr></thead><tbody>{seeds.map((q) => <tr key={q.steamId}><td className="mono">{q.steamId}</td><td>{q.status}</td><td className="whitespace-nowrap text-mute">{fmtDT(q.createdAt)}</td></tr>)}</tbody></table></div>
          )}
        </Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2" id="exclusions">
        <Card title={`Removal requests (${requests.length} open)`} actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/support?category=privacy">Support inbox →</Link>}>
          {requests.length === 0 ? <Empty>No open removal requests.</Empty> : (
            <ul className="grid gap-2">
              {requests.map((t) => {
                const sid = t.subject.slice(REMOVAL_SUBJECT_PREFIX.length);
                return (
                  <li key={t.id} className="rounded-xl border border-line p-3">
                    <p className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="mono break-all text-silver">{sid}</span><Link className="text-xs text-blue-2 underline" href={`/admin/support/${t.id}`}>{t.publicId} · {fmtDT(t.createdAt)}</Link></p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs text-mute">{(t.messages[0]?.body ?? "").slice(0, 400)}</p>
                    <div className="mt-2"><ActionButton small tone="danger" label="Exclude" url={`/api/admin/inventory/exclusions?t=${t.id}`} payload={{ steamId: sid }} reason confirm={`Excludes ${sid}: removed from the board and the queue, never listed or crawled again. Closes this request.`} successText="Account excluded" /></div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title={`Exclusion list (${nf(stats.exclusions)})`} actions={<ActionButton small tone="danger" label="Add exclusion" url="/api/admin/inventory/exclusions" reason confirm="The account is removed from the board and the queue and is never listed, crawled or re-added." fields={[{ name: "steamId", label: "SteamID64", required: true, placeholder: "7656119…" }]} successText="Account excluded" />}>
          {exclusions.length === 0 ? <Empty>No excluded accounts.</Empty> : (
            <div className="table-wrap max-h-80 overflow-y-auto">
              <table className="table">
                <caption className="sr-only">Excluded accounts</caption>
                <thead><tr><th scope="col">SteamID64</th><th scope="col">By</th><th scope="col">Reason</th><th scope="col">Since</th><th scope="col">Action</th></tr></thead>
                <tbody>
                  {exclusions.map((x) => (
                    <tr key={x.steamId}>
                      <td className="mono">{x.steamId}</td>
                      <td>{x.source === "self" ? "Owner" : x.source === "system" ? "System" : "Staff"}</td>
                      <td className="max-w-[220px] break-words text-xs text-mute">{x.reason}</td>
                      <td className="whitespace-nowrap text-mute">{fmtDT(x.createdAt)}</td>
                      <td><ActionButton small label="Remove" method="DELETE" url={`/api/admin/inventory/exclusions?x=${x.steamId}`} payload={{ steamId: x.steamId }} reason confirm="The account can be listed and crawled again." disabled={x.source === "self"} disabledReason="Only the owner can re-enable" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-dim">Showing the latest 100. Search by SteamID with the filter below.</p>
        </Card>
      </div>

      <div className="mb-4">
        <Card title="Background jobs" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/jobs">Jobs &amp; workers →</Link>}>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Inventory job schedules</caption>
              <thead><tr><th scope="col">Job</th><th scope="col">Every</th><th scope="col">Enabled</th><th scope="col">Last queued</th><th scope="col">Next run</th></tr></thead>
              <tbody>
                {JOBS.map((t) => {
                  const s = sched(t);
                  return <tr key={t}><td className="mono">{t}</td><td>{s ? (s.intervalSec >= 3600 ? `${s.intervalSec / 3600} h` : `${s.intervalSec / 60} min`) : "—"}</td><td>{s ? (s.enabled ? <span className="badge badge-ok">Yes</span> : <span className="badge badge-warn">Paused</span>) : <span className="badge">Not registered yet</span>}</td><td className="whitespace-nowrap text-mute">{fmtDT(s?.lastRunAt)}</td><td className="whitespace-nowrap text-mute">{fmtDT(s?.nextRunAt)}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-dim">Schedules are registered by the worker when it starts. Job results and errors are on the Jobs page.</p>
        </Card>
      </div>

      <h2 id="entries" className="display mb-2 scroll-mt-24 text-lg font-semibold">Leaderboard entries</h2>
      <FilterBar action="/admin/inventory">
        <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={lp.q} placeholder="Name, SteamID or country code" /></F>
        <F label="Show" name="show"><select id="f-show" name="show" className="select" defaultValue={show}><option value="">All entries</option><option value="visible">Visible</option><option value="hidden">Hidden</option></select></F>
      </FilterBar>

      {entries.length === 0 ? <Empty>{total === 0 && !lp.q && !show ? "No accounts are listed yet." : "No entries match these filters."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Leaderboard entries</caption>
            <thead><tr><th scope="col">Player</th><th scope="col">Country</th><th scope="col" className="text-right">Value</th><th scope="col" className="text-right">Items</th><th scope="col">Listed</th><th scope="col">Updated</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="min-w-[180px]">{e.userId ? <Link className="font-semibold text-blue-2 hover:underline" href={`/admin/users/${e.userId}`}>{e.personaName}</Link> : <span className="font-semibold">{e.personaName}</span>}<span className="mono block break-all text-xs text-dim">{e.steamId}</span></td>
                  <td className="whitespace-nowrap">{e.country ? `${countryName(e.country)} (${e.country})` : <span className="text-dim">Unknown</span>}</td>
                  <td className="mono text-right">{usd(e.totalUsdCents)}</td>
                  <td className="mono text-right">{nf(e.itemCount)}</td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(e.joinedAt)}</td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(e.updatedAt)}</td>
                  <td className="max-w-[240px]">{e.hiddenAt ? <><span className="badge badge-danger">Hidden</span><span className="mt-1 block break-words text-xs text-dim">{e.hiddenReason}</span></> : <span className="badge badge-ok">Visible</span>}</td>
                  <td className="min-w-[190px]">
                    <span className="flex flex-wrap gap-2">
                      {e.hiddenAt
                        ? <ActionButton small tone="primary" label="Unhide" method="PATCH" url={`/api/admin/inventory/entries/${e.id}`} payload={{ hidden: false }} reason confirm={`Show ${e.personaName} on the public leaderboard again.`} />
                        : <ActionButton small label="Hide" method="PATCH" url={`/api/admin/inventory/entries/${e.id}`} payload={{ hidden: true }} reason confirm={`Hides ${e.personaName} from the public leaderboard until staff unhide the entry.`} />}
                      <ActionButton small tone="danger" label="Exclude" url={`/api/admin/inventory/exclusions?e=${e.id}`} payload={{ steamId: e.steamId }} reason confirm={`Excludes ${e.steamId} for good: removed from the board and never listed or crawled again.`} successText="Account excluded" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/inventory" params={{ q: lp.q || undefined, show: show || undefined }} />
      <p className="mt-2 text-xs text-dim">Hide, unhide, exclude, un-exclude and adding seeds need a reason or are recorded as such in the audit log. Who is friends with whom is never stored: the queue keeps only where a SteamID was found until it has been processed, and that is not shown anywhere.</p>
    </>
  );
}
