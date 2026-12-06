import Link from "next/link";
import { PRESETS, TIMEZONES, rangeQuery, type Range } from "@/lib/admin/analytics";

/** Range, comparison, timezone and bot/staff filters. Everything lives in the URL (GET form + preset links). */
export function RangeBar({ r, action, extra = {} }: { r: Range; action: string; extra?: Record<string, string | undefined> }) {
  return (
    <div className="panel mb-4 p-3">
      <nav aria-label="Date range presets" className="mb-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <Link key={p.key} href={`${action}${rangeQuery({ ...r, preset: p.key }, extra)}`} aria-current={r.preset === p.key ? "true" : undefined} className={`btn btn-sm ${r.preset === p.key ? "btn-primary" : "btn-ghost"}`}>{p.label}</Link>
        ))}
        {r.preset === "custom" && <span className="badge badge-blue self-center">Custom range</span>}
      </nav>
      <form method="get" action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="range" value="custom" />
        {Object.entries(extra).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <div className="min-w-[140px] flex-1 sm:flex-none"><label className="label !text-xs" htmlFor="r-from">From</label><input id="r-from" className="input" type="date" name="from" defaultValue={r.from} max={r.to} required /></div>
        <div className="min-w-[140px] flex-1 sm:flex-none"><label className="label !text-xs" htmlFor="r-to">To (inclusive)</label><input id="r-to" className="input" type="date" name="to" defaultValue={r.to} required /></div>
        <div className="min-w-[170px] flex-1 sm:flex-none"><label className="label !text-xs" htmlFor="r-tz">Time zone</label><select id="r-tz" className="select" name="tz" defaultValue={r.tz}>{TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}</select></div>
        <div className="min-w-[150px] flex-1 sm:flex-none"><label className="label !text-xs" htmlFor="r-compare">Comparison</label><select id="r-compare" className="select" name="compare" defaultValue={r.compare ? "1" : "0"}><option value="1">Previous {r.days} day{r.days === 1 ? "" : "s"}</option><option value="0">Off</option></select></div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-mute"><input type="checkbox" name="bots" value="1" defaultChecked={r.includeBots} />Include bots</label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-mute"><input type="checkbox" name="staff" value="1" defaultChecked={r.includeStaff} />Include staff</label>
        <button className="btn btn-primary btn-sm">Apply</button>
        <Link href={action} className="btn btn-ghost btn-sm">Reset</Link>
      </form>
      <p className="mt-3 text-xs text-dim">
        Showing {r.from} → {r.to} ({r.days} day{r.days === 1 ? "" : "s"}, {r.tz}){r.compare ? `, compared with the previous ${r.days} day${r.days === 1 ? "" : "s"}` : ""}.
        {" "}Bot traffic is {r.includeBots ? <strong className="text-warn">included</strong> : "excluded"} and staff traffic is {r.includeStaff ? <strong className="text-warn">included</strong> : "excluded"} (default: both excluded).
      </p>
    </div>
  );
}
