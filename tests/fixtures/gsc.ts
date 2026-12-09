/** Search Console searchanalytics.query response fixtures (shape as documented by Google). Synthetic numbers. */
import type { GscRow } from "@/lib/gsc";

export const QUERY_CUR = {
  rows: [
    { keys: ["cs2 report player"], clicks: 120, impressions: 2000, ctr: 0.06, position: 3.2 },
    { keys: ["cs2 crosshair codes"], clicks: 5, impressions: 1500, ctr: 0.0033, position: 8.1 }, // low CTR
    { keys: ["cs2 sensitivity converter"], clicks: 2, impressions: 400, ctr: 0.005, position: 14.6 }, // low CTR + striking distance
    { keys: ["cs2 trust factor"], clicks: 1, impressions: 90, ctr: 0.011, position: 22.4 }, // striking distance, too few impressions for low CTR
    { keys: ["cs2 ban checker"], clicks: 0, impressions: 30, ctr: 0, position: 31.2 }, // outside 11–30
    { keys: ["new query only now"], clicks: 3, impressions: 60, ctr: 0.05, position: 10.4 },
  ],
  responseAggregationType: "byProperty",
};

export const QUERY_PREV = {
  rows: [
    { keys: ["cs2 report player"], clicks: 100, impressions: 1800, ctr: 0.0556, position: 3.5 },
    { keys: ["cs2 crosshair codes"], clicks: 8, impressions: 1200, ctr: 0.0067, position: 9 },
    { keys: ["cs2 sensitivity converter"], clicks: 1, impressions: 300, ctr: 0.0033, position: 16 },
    { keys: ["cs2 trust factor"], clicks: 0, impressions: 40, ctr: 0, position: 25 },
    { keys: ["cs2 ban checker"], clicks: 0, impressions: 10, ctr: 0, position: 40 },
  ],
};

export const PAGE_CUR = {
  rows: [
    { keys: ["https://example.test/report"], clicks: 90, impressions: 2500, ctr: 0.036, position: 4 },
    { keys: ["https://example.test/crosshair"], clicks: 4, impressions: 1000, ctr: 0.004, position: 9 },
    { keys: ["https://example.test/new-page"], clicks: 10, impressions: 100, ctr: 0.1, position: 6 },
  ],
};

export const PAGE_PREV = {
  rows: [
    { keys: ["https://example.test/report"], clicks: 100, impressions: 2400, ctr: 0.0417, position: 4 },
    { keys: ["https://example.test/crosshair"], clicks: 20, impressions: 900, ctr: 0.022, position: 7 },
    { keys: ["https://example.test/gone"], clicks: 6, impressions: 50, ctr: 0.12, position: 5 }, // dropped to zero
    { keys: ["https://example.test/tiny"], clicks: 3, impressions: 30, ctr: 0.1, position: 5 }, // below the 5-click floor
  ],
};

/** Malformed rows must be dropped or zeroed, never trusted. */
export const MALFORMED = { rows: [null, "x", { keys: ["ok"], clicks: "12", impressions: 5, ctr: 0.1, position: Infinity }, { clicks: 1, impressions: 2, ctr: 0.5, position: 1 }] };

/** Daily rows for both periods: `all` has every day; `final` lacks the last `lag` days. */
export function dateRows(start: string, days: number, lag = 0): { rows: GscRow[] } {
  const rows: GscRow[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  for (let i = 0; i < days - lag; i++) {
    rows.push({ keys: [d.toISOString().slice(0, 10)], clicks: 10 + i, impressions: 100 + 10 * i, ctr: (10 + i) / (100 + 10 * i), position: 5 });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return { rows };
}
