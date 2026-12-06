import { adminRoute } from "@/lib/admin";
import { csvResponse, fail, toCsv } from "@/lib/http";
import { breakdown, isDimension, parseRange } from "@/lib/admin/analytics";

const MAX_ROWS = 5000;

/** CSV export of one drilldown. Aggregates only: no visitor hashes, user ids or IP data leave the system. */
export const GET = adminRoute("analytics.export", async ({ req, log }) => {
  const sp = req.nextUrl.searchParams;
  const dim = sp.get("dimension") ?? "";
  if (!isDimension(dim)) return fail(400, "Unknown dimension.", "validation");
  const r = parseRange(sp);
  const t = await breakdown(dim, r.cur, r, 1, MAX_ROWS);
  const cols = t.columns.map((c) => c.key);
  const csv = toCsv(t.rows.map((row) => Object.fromEntries(cols.map((c) => [c, row[c]]))), cols);
  await log({ action: "analytics.export", subjectType: "Analytics", subjectId: dim, after: { from: r.from, to: r.to, tz: r.tz, includeBots: r.includeBots, includeStaff: r.includeStaff, rows: t.rows.length } });
  return csvResponse(`cs2police-${dim}-${r.from}_${r.to}.csv`, csv);
});
