import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { DEFAULT_SCHEDULES } from "@/lib/jobs/queue";
import { fmtAge, fmtInterval, redactSecrets } from "@/lib/admin/ops";
import { Card, PageHead, fmtDT } from "@/components/admin/ui";
import { VERIFIED_BUILD, COMMANDS_UPDATED } from "@/content/commands";

export const metadata = { title: "Data freshness" };
export const dynamic = "force-dynamic";

/** Where each refreshed dataset comes from. Static datasets are listed with the version they were verified against. */
const SOURCE: Record<string, string> = {
  "metrics.players": "Steam Web API (player count)",
  "watchlist.poll": "Steam Web API (public ban records)",
  "news.fetch": "Steam news feed, app 730",
  "prices.refresh": "Skinport public price list",
  "inventory.leaderboard_refresh": "Steam inventories + reference prices",
  "inventory.discover": "Public Steam friend lists and inventories",
  "esports.matches": "PandaScore",
  "esports.tournaments": "PandaScore",
  "esports.teams": "PandaScore",
  "seo.indexnow": "IndexNow",
  "seo.gsc_sitemaps": "Google Search Console",
};
const STATIC = [
  { name: "Console command reference", version: `CS2 build ${VERIFIED_BUILD.patch} (${VERIFIED_BUILD.date})`, checked: COMMANDS_UPDATED, how: "Checked against the SteamDatabase GameTracking-CS2 dump; re-verify after each CS2 update." },
  { name: "Sticker catalog & Doppler phases", version: "ByMykel/CSGO-API pinned commit", checked: "2026-12-09", how: "scripts/refresh-ByMykel.ts (refuses a snapshot under 90% of the previous size)." },
  { name: "Weapon penetration values", version: "weapons.vdata, CS2 build 1.42.0.1", checked: "2026-12-09", how: "scripts/refresh-weapon-vdata.ts" },
  { name: "Grenade lineups", version: "ReneRebsdorf/CS2-annotations pinned commit", checked: "2026-12-09", how: "scripts/import-lineups.ts" },
];

const summarise = (r: unknown): string => {
  if (!r || typeof r !== "object") return "—";
  const nums = Object.entries(r as Record<string, unknown>).filter(([, v]) => typeof v === "number").slice(0, 3);
  return nums.length ? nums.map(([k, v]) => `${k}: ${v}`).join(", ") : "—";
};

export default async function FreshnessPage() {
  await adminPage("jobs.read");
  const schedules = await db.jobSchedule.findMany();
  const rows = await Promise.all(DEFAULT_SCHEDULES.map(async (d) => {
    const s = schedules.find((x) => x.type === d.type);
    const [ok, bad] = await Promise.all([
      db.job.findFirst({ where: { type: d.type, status: "DONE" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true, result: true } }),
      db.job.findFirst({ where: { type: d.type, OR: [{ status: "DEAD" }, { lastError: { not: null } }] }, orderBy: { createdAt: "desc" }, select: { createdAt: true, lastError: true } }),
    ]);
    const interval = s?.intervalSec ?? d.intervalSec;
    const next = s?.lastRunAt ? new Date(s.lastRunAt.getTime() + interval * 1000) : null;
    const stale = !ok?.finishedAt || Date.now() - ok.finishedAt.getTime() > interval * 3 * 1000;
    return { type: d.type, description: d.description, enabled: s?.enabled ?? true, interval, lastRun: s?.lastRunAt ?? null, ok, bad, next, stale };
  }));
  return (
    <>
      <PageHead title="Data freshness" lead="When each dataset last refreshed successfully, when it was last attempted, what failed and when it runs next. Jobs only write after validating a response, so a failed refresh leaves the previous data in place." />
      <Card title="Scheduled refreshes">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Job</th><th>Source</th><th>Every</th><th>Last attempt</th><th>Last success</th><th>Records</th><th>Last failure</th><th>Next run</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.type}>
                  <td><span className="mono">{r.type}</span>{!r.enabled && <span className="badge ml-1">off</span>}{r.enabled && r.stale && <span className="badge badge-warn ml-1">stale</span>}<p className="text-xs text-dim">{r.description}</p></td>
                  <td className="text-sm">{SOURCE[r.type] ?? "Internal"}</td>
                  <td>{fmtInterval(r.interval)}</td>
                  <td>{r.lastRun ? `${fmtAge(Math.round((Date.now() - r.lastRun.getTime()) / 1000))} ago` : "never"}</td>
                  <td>{r.ok?.finishedAt ? fmtDT(r.ok.finishedAt) : "never"}</td>
                  <td className="text-xs">{summarise(r.ok?.result)}</td>
                  <td className="max-w-xs text-xs">{r.bad ? <>{fmtDT(r.bad.createdAt)}<br /><span className="text-dim">{String(redactSecrets(r.bad.lastError ?? "")).slice(0, 160)}</span></> : "none recorded"}</td>
                  <td>{!r.enabled ? "disabled" : r.next ? fmtDT(r.next) : "on next worker tick"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="mt-4">
        <Card title="Bundled datasets (updated by release, not by jobs)">
          <ul className="grid gap-2 text-sm">{STATIC.map((s) => <li key={s.name}><strong>{s.name}</strong> — {s.version}; checked {s.checked}. <span className="text-dim">{s.how}</span></li>)}</ul>
        </Card>
      </div>
    </>
  );
}
