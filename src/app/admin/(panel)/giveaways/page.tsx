import { drawQuery, invitationKey } from "@/lib/giveaway-calendar";
import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { CONTACT_RETENTION_DAYS, ensureDefaultGiveaway, giveawayStats, isOpen, listEntries, type EntryFilters } from "@/lib/giveaway";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { ExportEntries, GiveawaySettingsForm, RevealContact } from "@/components/admin/giveaway/GiveawayControls";

export const metadata = { title: "Giveaways" };

const STATUS_BADGE = { DRAFT: "badge", LIVE: "badge badge-blue", CLOSED: "badge badge-warn", DRAWN: "badge badge-ok" } as const;

export default async function GiveawaysPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await adminPage("giveaway.read");
  const manage = can(auth.user.role, "giveaway.manage");
  const sp = await searchParams;
  const { page, size, skip, take, q, get } = listParams(sp);

  await ensureDefaultGiveaway();
  const all = await db.giveaway.findMany({ orderBy: { startsAt: "desc" } });
  const now = new Date();
  const group = (item: typeof all[number]) => isOpen(item, now) ? 0 : item.startsAt > now ? 2 : 1;
  all.sort((a,b) => group(a) - group(b) || (group(a) === 1 ? -1 : 1) * (a.endsAt.getTime() - b.endsAt.getTime()));
  const g = all.find((x) => x.id === get("g")) ?? all[0];
  const base = "/admin/giveaways";
  const gq = g.id === all[0].id ? "" : `g=${g.id}&`;
  const href = (qs = "") => `${base}${gq || qs ? `?${gq}${qs}` : ""}`.replace(/[?&]$/, "");

  const bonus = get("bonus") === "yes" || get("bonus") === "no" ? (get("bonus") as "yes" | "no") : undefined;
  const state = g.status === "DRAWN" && !get("state") ? "winners" : ["active", "disqualified", "winners", "delivered"].includes(get("state") ?? "") ? (get("state") as EntryFilters["state"]) : undefined;
  const today = get("today") === "1";
  const filters: EntryFilters = { q: q || undefined, bonus, state, today };

  const [stats, list] = await Promise.all([giveawayStats(g.id), listEntries(g.id, filters, { skip, take })]);
  const open = isOpen(g, now);
  const campaign = invitationKey(g.slug);
  const counts = campaign && manage ? await Promise.all([
    db.giveawayMail.count({where:{campaign}}),
    db.giveawayMail.count({where:{campaign,sentAt:{not:null}}}),
    db.giveawayMail.count({where:{campaign,clickedAt:{not:null}}}),
    db.giveawayMail.count({where:{campaign,stoppedAt:{not:null}}}),
  ]) : null;
  const ended = g.endsAt <= now;
  const canDraw = g.status === "CLOSED" || (g.status === "LIVE" && ended);
  const noManage = manage ? undefined : "Needs the giveaway.manage permission (admin or owner)";
  const api = `/api/admin/giveaways/${g.id}`;

  return (
    <>
      <PageHead title="Giveaways" lead="Entries, tickets and the draw. Email addresses and trade links are stored encrypted and are shown only through “Reveal contact details” or the CSV export, both of which need a reason and are written to the audit log."
        actions={<><Link className="btn btn-ghost btn-sm" href={"/giveaway"+drawQuery(g.slug)}>Public page</Link><Link className="btn btn-ghost btn-sm" href={"/giveaway/rules"+drawQuery(g.slug)}>Official rules</Link></>} />

      {counts && <p className="panel mb-4 p-4 text-sm">
        <strong>{g.slug === "christmas-gloves" ? "Daily ticket reminder" : "New giveaway invitation"}</strong>
        {" · "}{counts[0]} queued · {counts[1]} accepted by provider · {counts[2]} unique link opens · {counts[3]} skipped or stopped
        <span className="mt-1 block text-dim">Email scanners can open links. An open is separate from an entry.</span>
      </p>}
      {all.length > 1 && (
        <nav aria-label="Giveaways" className="mb-4 flex flex-wrap gap-2">
          {all.map((x) => <Link key={x.id} href={x.id === all[0].id ? base : `${base}?g=${x.id}`} aria-current={x.id === g.id ? "page" : undefined} className={`btn btn-sm ${x.id === g.id ? "btn-primary" : "btn-ghost"}`}>{x.title.slice(0, 40)} · {isOpen(x, now) ? "Open" : x.status === "LIVE" ? (x.startsAt > now ? "Scheduled" : "Ready to draw") : x.status}</Link>)}
        </nav>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Entries" value={stats.entries} href={href("state=all")} sub="All entries, including disqualified" />
        <Kpi label="Total tickets" value={stats.totalTickets} href={href("state=active")} sub="Base, daily and name tickets" />
        <Kpi label="With name bonus" value={stats.withBonus} href={href("bonus=yes")} sub={`Name contained “${g.bonusNameTag}” at the last check`} />
        <Kpi label="Disqualified" value={stats.disqualified} href={href("state=disqualified")} sub="Excluded from the draw" />
        <Kpi label="Entries today" value={stats.today} href={href("today=1")} sub="Since 00:00 UTC" />
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <Card title="Settings">
          {manage ? <GiveawaySettingsForm key={g.updatedAt.toISOString()} g={{ id: g.id, title: g.title, prizeText: g.prizeText, winnersCount: g.winnersCount, startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString(), status: g.status, bonusNameTag: g.bonusNameTag, bonusTickets: g.bonusTickets, rulesExtra: g.rulesExtra }} /> : (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2"><dt className="text-xs text-dim">Title</dt><dd>{g.title}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs text-dim">Prize</dt><dd>{g.prizeText}</dd></div>
              <div><dt className="text-xs text-dim">Winners</dt><dd className="mono">{g.winnersCount}</dd></div>
              <div><dt className="text-xs text-dim">Bonus</dt><dd className="mono">+{g.bonusTickets} for “{g.bonusNameTag}”</dd></div>
              <div><dt className="text-xs text-dim">Entries open</dt><dd className="mono">{fmtDT(g.startsAt)}</dd></div>
              <div><dt className="text-xs text-dim">Entries close</dt><dd className="mono">{fmtDT(g.endsAt)}</dd></div>
            </dl>
          )}
        </Card>

        <Card title="Status & draw">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-dim">Status</dt><dd><span className={STATUS_BADGE[g.status]}>{g.status}</span></dd></div>
            <div><dt className="text-xs text-dim">Accepting entries now</dt><dd>{open ? "Yes" : g.status === "LIVE" && g.startsAt > now ? "Not yet (start date in the future)" : g.status === "LIVE" && ended ? "No (end date passed)" : "No"}</dd></div>
            <div><dt className="text-xs text-dim">Winners drawn</dt><dd className="mono">{stats.winners} of {g.winnersCount}{g.drawnAt ? ` · ${fmtDT(g.drawnAt)}` : ""}</dd></div>
            <div><dt className="text-xs text-dim">Prizes marked delivered</dt><dd className="mono">{stats.delivered}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <ActionButton small tone="danger" label="Close entries" url={`${api}/close`} reason confirm="Stops new entries and changes immediately and removes the announcement bar from the site. Entrants keep their entries. You can reopen by setting the status back to LIVE before drawing." disabled={!manage || g.status !== "LIVE"} disabledReason={noManage ?? (g.status === "DRAWN" ? "Already drawn" : "Not live")} successText="Entries closed" />
            <ActionButton small tone="primary" label="Draw winners" url={`${api}/draw`} reason
              confirm={`Draws ${g.winnersCount} winner${g.winnersCount === 1 ? "" : "s"} at random, weighted by tickets, from entries that are not disqualified. Steam display names are re-checked first: an entry that no longer contains “${g.bonusNameTag}” loses only its name bonus, and if Steam is unavailable nothing is drawn. This private draw runs once. It sends no emails. Click Congratulate winner individually to send each notice.`}
              disabled={!manage || !canDraw} disabledReason={noManage ?? (g.status === "DRAWN" ? "Already drawn" : "Close entries first (or wait for the end date)")} successText="Winners drawn" />
            {manage && <ExportEntries giveawayId={g.id} filters={{ q: filters.q, bonus, state, today }} />}
          </div>
          <p className="mt-3 text-xs text-dim">The draw is private. Only Congratulate winner sends a winner email. To replace a winner who is disqualified or does not respond, filter the table to winners and use “Redraw one” on that row. Draw, redraw, disqualify, reveal and export need admin or owner and a fresh authenticator check. Contact details are erased automatically {CONTACT_RETENTION_DAYS} days after the end date (emails of marketing opt-ins are kept).</p>
        </Card>
      </div>

      <FilterBar action={base}>
        {gq && <input type="hidden" name="g" value={g.id} />}
        <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={q} placeholder="Steam name or SteamID64" /></F>
        <F label="Name bonus" name="bonus"><select id="f-bonus" name="bonus" className="select" defaultValue={bonus ?? ""}><option value="">All</option><option value="yes">With bonus</option><option value="no">Without bonus</option></select></F>
        <F label="Entry state" name="state"><select id="f-state" name="state" className="select" defaultValue={state ?? ""}><option value="all">All</option><option value="active">Not disqualified</option><option value="disqualified">Disqualified</option><option value="winners">Winners</option><option value="delivered">Prize delivered</option></select></F>
        <F label="Entered" name="today"><select id="f-today" name="today" className="select" defaultValue={today ? "1" : ""}><option value="">Any time</option><option value="1">Today (UTC)</option></select></F>
      </FilterBar>

      {list.rows.length === 0 ? <Empty>{stats.entries === 0 ? "No entries yet." : "No entries match these filters."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Giveaway entries</caption>
            <thead><tr><th scope="col">User</th><th scope="col">SteamID</th><th scope="col" className="text-right">Tickets</th><th scope="col">Bonus</th><th scope="col">Entered</th><th scope="col">Status</th><th scope="col">Shared IP</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {list.rows.map((e) => {
                const eapi = `/api/admin/giveaways/entries/${e.id}`;
                const winner = !!e.wonAt;
                const pending = winner && !e.hasLink && !e.deliveredAt;
                const expired = pending && !!e.claimBy && e.claimBy <= now;
                return (
                  <tr key={e.id}>
                    <td className="min-w-[160px]"><Link className="font-semibold text-blue-2 hover:underline" href={`/admin/users/${e.userId}`}>{e.persona}</Link>{e.userState && e.userState !== "ACTIVE" ? <span className="badge badge-warn ml-2">{e.userState}</span> : null}{e.marketingOptIn ? <span className="mt-0.5 block text-xs text-dim">Marketing email: opted in</span> : null}</td>
                    <td className="mono whitespace-nowrap text-xs">{e.steamId ?? "—"}</td>
                    <td className="mono text-right">{e.tickets}</td>
                    <td className="whitespace-nowrap">{e.bonusTickets > 0 ? <span className="badge badge-ok">+{e.bonusTickets}</span> : <span className="text-dim">No</span>}<span className="mt-0.5 block text-xs text-dim">{e.bonusCheckedAt ? `checked ${fmtDT(e.bonusCheckedAt)}` : "name not checked yet"}</span></td>
                    <td className="mono whitespace-nowrap text-xs text-mute">{fmtDT(e.createdAt)}</td>
                    <td className="min-w-[150px]">
                      {e.disqualifiedAt ? <><span className="badge badge-danger">Disqualified</span><span className="mt-1 block max-w-[240px] text-xs text-dim">{e.disqualifiedReason}</span></> : winner ? <span className="badge badge-ok">Winner #{e.winnerRank}</span> : <span className="badge">Entered</span>}
                      <span className="mt-1 block text-xs text-mute">{e.hasLink ? "Trade link saved" : "No trade link"}</span>
                      {winner && !e.deliveredAt && <span className="mt-1 block text-xs">
                        {e.notifiedAt ? <>Emailed {fmtDT(e.notifiedAt)}</> : "Private · not yet contacted"}
                        {e.claimBy && <strong className={expired ? "block text-danger" : "block text-blue-2"}>{expired ? "Expired" : "Link due"} {fmtDT(e.claimBy)}</strong>}
                      </span>}
                      {e.deliveredAt ? <span className="mt-1 block text-xs text-mute">Delivered {fmtDT(e.deliveredAt)}{e.deliveryNote ? ` · ${e.deliveryNote}` : ""}</span> : null}
                    </td>
                    <td className="whitespace-nowrap">{e.sharedIp > 1 ? <span className="badge badge-warn" title="Entries in this giveaway from the same hashed IP address">{e.sharedIp} entries</span> : <span className="text-dim">—</span>}</td>
                    <td className="min-w-[240px]">
                      {manage ? (
                        <span className="flex flex-wrap items-start gap-2">
                          <RevealContact entryId={e.id} />
                          {e.disqualifiedAt
                            ? <ActionButton small label="Reinstate" url={`${eapi}/reinstate`} reason confirm="Puts this entry back into the giveaway. It does not restore a winner position." />
                            : !winner && <ActionButton small tone="danger" label="Disqualify" url={`${eapi}/disqualify`} reason confirm="Excludes this entry from the draw. The entrant sees that the entry is disqualified." />}
                          {winner && !e.deliveredAt && !e.notifiedAt && <>
                            <ActionButton small tone="primary" label="Congratulate winner" url={`${eapi}/notice`} payload={{ mode: "send" }}
                              confirm={pending ? "Send the winner email now? The 24-hour link deadline starts when the provider accepts the email." : "Send the winner email now? The link is already saved and no reply is required."}
                              successText="Winner email accepted" />
                            <ActionButton small label="Record manual email" url={`${eapi}/notice`} payload={{ mode: "manual" }}
                              confirm="Only confirm if you just sent the winner an email yourself. This records the notice now and starts the 24-hour window for a missing link. It sends no email."
                              successText="Email recorded" />
                          </>}
                          {pending && e.notifiedAt && <ActionButton small label="Record email reply" url={`${eapi}/notice`} payload={{ mode: "reply" }}
                            fields={[{ name: "tradeUrl", type: "password", required: true, label: "Winner’s Steam trade link" },
                              { name: "received", required: true, label: "Time reply arrived (UTC)", placeholder: "2027-01-01T14:30:00Z" }]}
                            confirm="Verify the reply came from the entry email. Use the original mailbox timestamp, even if you are processing it after the deadline."
                            successText="Trade link saved" />}
                          {winner && (e.hasLink || e.deliveredAt) && !e.disqualifiedAt && <ActionButton small label={e.deliveredAt ? "Edit delivery note" : "Mark delivered"} url={`${eapi}/delivered`} confirm="Records that the prize was sent. Do not put a trade link or an email address in the note." fields={[{ name: "note", label: "Delivery note (optional)", placeholder: e.deliveryNote ?? "e.g. Trade offer accepted" }]} successText="Marked as delivered" />}
                          {winner && !e.deliveredAt && (!pending || expired) && <ActionButton small tone="danger" label="Redraw one" url={`${api}/redraw`} payload={{ entryId: e.id, expired }} reason confirm={`Check the inbox for on-time replies before proceeding. Removes this entry as winner #${e.winnerRank}, disqualifies it with your reason, and draws one replacement at random (weighted by tickets) from the remaining eligible entries. Use it for a winner who is disqualified or did not respond in time.`} successText="Replacement drawn" />}
                        </span>
                      ) : <span className="text-xs text-dim">View only</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} size={size} total={list.total} base={base} params={{ g: gq ? g.id : undefined, q: q || undefined, bonus, state, today: today ? "1" : undefined }} />
      <p className="mt-2 text-xs text-dim">“Shared IP” counts entries in this giveaway that came from the same hashed IP address. It is a hint for review, not proof: households, schools and mobile networks share addresses.</p>
    </>
  );
}
