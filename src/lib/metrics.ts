import { db } from "./db";
import { fetchCs2PlayerCount, fetchCs2ServerStatus, type Cs2ServerStatus } from "./steam/api";

async function cached<T>(key: string, maxAgeSec: number, load: () => Promise<T | null>): Promise<{ value: T; ts: string } | null> {
  const last = await db.metricSnapshot.findFirst({ where: { key }, orderBy: { ts: "desc" } }).catch(() => null);
  if (last && Date.now() - last.ts.getTime() < maxAgeSec * 1000) return { value: last.value as T, ts: last.ts.toISOString() };
  const fresh = await load();
  if (fresh === null) return last ? { value: last.value as T, ts: last.ts.toISOString() } : null;
  const row = await db.metricSnapshot.create({ data: { key, value: fresh as never } }).catch(() => null);
  return { value: fresh, ts: (row?.ts ?? new Date()).toISOString() };
}

/** CS2 concurrent players from Steam, cached for 5 minutes; null means genuinely unavailable. */
export function playerCount() {
  return cached<number>("cs2.players", 300, fetchCs2PlayerCount);
}

/** ISR homepages must never do a no-store Steam fetch, even on a cold cache.
 * The metrics worker samples every ten minutes. Allow five minutes for scheduling delays. */
export async function homePlayerCount() {
  const row = await db.metricSnapshot.findFirst({
    where: { key: "cs2.players", ts: { gte: new Date(Date.now() - 15 * 60_000) } },
    orderBy: { ts: "desc" },
    select: { ts: true, value: true },
  });
  if (!row || typeof row.value !== "number" || !Number.isSafeInteger(row.value) || row.value < 0) return null;
  return { value: row.value, ts: row.ts.toISOString() };
}

export function serverStatus() {
  return cached<Cs2ServerStatus>("cs2.status", 120, fetchCs2ServerStatus);
}

export async function playerHistory(hours = 48): Promise<{ ts: string; value: number }[]> {
  const rows = await db.metricSnapshot.findMany({ where: { key: "cs2.players", ts: { gte: new Date(Date.now() - hours * 3600_000) } }, orderBy: { ts: "asc" }, take: 2000 }).catch(() => []);
  return rows.map((r) => ({ ts: r.ts.toISOString(), value: r.value as number }));
}
