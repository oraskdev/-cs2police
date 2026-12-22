import { createHash } from "node:crypto";
import { dailySearchSummary } from "../admin/daily-search";
import { gscClient, searchRange, sitemapStatus } from "../admin/gsc";
import type { GscRow } from "../admin/gsc-core";
import { db } from "../db";
import { env } from "../env";
import { providerFetch } from "../usage";

const DAY = 86_400_000;
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const stamp = () => new Date().toISOString();
type Mail = (id: string, subject: string, body: string) => Promise<boolean>;

// Only aggregate web search metrics enter the private Render logs. Never include queries or credentials.
export function searchHealth(rows: GscRow[], now: number, mapErrors: number) {
  const summary = dailySearchSummary(rows, [], new Date(now).toISOString());
  const alerts = [...(summary?.comparison?.alerts ?? []).map(a => "Three days: " + a)];
  const day = summary?.date;
  const prior = day && rows.find(r => r.keys?.[0] === date(Date.parse(day) - 7 * DAY));
  const weekAgo = prior ? { clicks: prior.clicks, impressions: prior.impressions, position: prior.position } : null;
  if (!day || day < date(now - 4 * DAY)) alerts.push("Final Google data missing or over four days old");
  if (summary && weekAgo) {
    const current = summary.current;
    if (weekAgo.impressions >= 100 && current.impressions <= weekAgo.impressions / 2)
      alerts.push("One day: impressions down at least 50%");
    if (weekAgo.clicks >= 20 && current.clicks <= weekAgo.clicks / 2)
      alerts.push("One day: clicks down at least 50%");
    if (Math.min(weekAgo.impressions, current.impressions) >= 100 && current.position - weekAgo.position >= 5)
      alerts.push("One day: average position worsened by at least five places");
  }
  if (mapErrors) alerts.push("Google reports sitemap errors");
  return { checkedAt: new Date(now).toISOString(), date: day ?? null, current: summary?.current ?? null,
    previous: summary?.previous ?? null, weekAgo, comparison: summary?.comparison ?? null, mapErrors, alerts };
}

async function notify(id: string, subject: string, text: string) {
  const to = env.ownerAlertEmail;
  let accepted = false;
  try {
    if (to && env.resendApiKey) {
      // No reads from the database, including preference lookups, on the incident delivery path.
      const res = await providerFetch("resend", "https://api.resend.com/emails", {
        method: "POST", redirect: "error",
        headers: { Authorization: "Bearer " + env.resendApiKey, "Content-Type": "application/json",
          "Idempotency-Key": "cs2police-" + createHash("sha256").update(id).digest("hex") },
        body: JSON.stringify({ from: env.emailFrom, to: [to], subject: "CS2Police · " + subject, text }),
      }, { retries: 1, timeoutMs: 5000 });
      accepted = res.ok;
    }
  } catch { /* Retry on the next check. */ }
  console.info("CS2Police owner alert", JSON.stringify({ at: stamp(), subject, accepted }));
  return accepted;
}

async function probe() {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      db.$queryRaw`SELECT 1`.then(() => true),
      new Promise<false>(resolve => { timeout = setTimeout(() => resolve(false), 4000); }),
    ]);
  } catch { return false; }
  finally { clearTimeout(timeout); }
}

// This timer is independent of the database-backed job queue. A down database cannot run its own alerts.
export function databaseWatch(check: () => Promise<boolean>, mail: Mail, pause: () => Promise<void>) {
  let incident: string | undefined;
  let sent = false;
  return async () => {
    const first = await check();
    if (!first) await pause();
    const up = first || await check();
    if (!up && !incident) {
      incident = stamp();
      console.warn("CS2Police database down", incident);
    }
    if (!incident) return;
    if (!up && !sent) {
      sent = await mail("down-" + incident, "Database check failed twice",
        "Two database probes failed at " + incident + ". Check " + env.origin + "/api/ready and Render Postgres events.");
    } else if (up) {
      if (sent && !(await mail("up-" + incident, "Database responding again",
        "The database now responds to SELECT 1 after the incident at " + incident + ". Check " + env.origin + "/api/ready."))) return;
      console.info("CS2Police database recovered", stamp());
      incident = undefined;
      sent = false;
    }
  };
}

export function googleWatch(mail: Mail) {
  let delivered = "";
  return async () => {
    const now = Date.now();
    const link = env.origin + "/admin/seo/search-console";
    let report;
    try {
      const client = await gscClient();
      if (!client) throw new Error("Unconfigured");
      const [days, maps] = await Promise.all([
        searchRange(client, ["date"], date(now - 14 * DAY), date(now), 15, "final"),
        sitemapStatus(client),
      ]);
      report = searchHealth(days, now, maps.reduce((sum, m) => sum + m.errors, 0));
    } catch {
      console.warn("CS2Police search health unavailable", stamp());
      const key = "access-" + date(now);
      if (delivered !== key && await mail(key, "Search Console check unavailable", "Check credentials and Google API availability at " + link)) delivered = key;
      return;
    }
    console.info("CS2Police search health", JSON.stringify(report));
    if (!report.alerts.length) { delivered = ""; return; }
    const key = JSON.stringify([report.date, report.alerts, date(now)]);
    if (delivered === key) return;
    const c = report.current;
    const body = [
      "Latest finalized Google web search day (Pacific time): " + (report.date ?? "unavailable"),
      ...(c ? [c.impressions + " impressions, " + c.clicks + " clicks, average position " + (c.impressions ? c.position.toFixed(1) : "unavailable")] : []),
      ...report.alerts, "Changes compare the same weekdays one week earlier.", link,
    ].join("\n");
    if (await mail(key, "Search warning", body)) delivered = key;
  };
}

export function startHealthMonitor() {
  if (!env.ownerAlertEmail || env.commit === "dev" || process.env.IS_PULL_REQUEST === "true") return () => {};
  const timers: ReturnType<typeof setInterval>[] = [];
  function start(fn: () => Promise<void>, interval: number) {
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try { await fn(); }
      catch { console.warn("CS2Police monitor check failed", stamp()); }
      finally { busy = false; }
    };
    void tick();
    const timer = setInterval(tick, interval);
    timer.unref();
    timers.push(timer);
  }
  console.info("CS2Police monitor started", JSON.stringify({ emailConfigured: !!env.resendApiKey }));
  start(databaseWatch(probe, notify, () => new Promise(resolve => setTimeout(resolve, 1500))), 10_000);
  start(googleWatch(notify), 15 * 60_000);
  return () => timers.forEach(t => clearInterval(t));
}
