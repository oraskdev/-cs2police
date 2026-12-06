import { db } from "./db";

/** Per-day provider call counters for quota dashboards. Failures here never break a request. */
export async function countApi(provider: string, error = false) {
  const day = new Date().toISOString().slice(0, 10);
  try {
    await db.apiUsage.upsert({
      where: { day_provider: { day, provider } },
      create: { day, provider, calls: 1, errors: error ? 1 : 0 },
      update: { calls: { increment: 1 }, errors: { increment: error ? 1 : 0 } },
    });
  } catch {}
}

export async function logError(kind: string, message: string, path?: string, meta?: Record<string, unknown>) {
  try {
    await db.errorLog.create({ data: { kind, message: message.slice(0, 500), path, meta: meta as never } });
  } catch {}
}

type Breaker = { fails: number; openUntil: number };
const breakers = new Map<string, Breaker>();

/** Minimal circuit breaker: after 5 consecutive failures, short-circuit for 60s. */
export function breakerOpen(name: string): boolean {
  const b = breakers.get(name);
  return !!b && b.openUntil > Date.now();
}
export function breakerReport(name: string, ok: boolean) {
  const b = breakers.get(name) ?? { fails: 0, openUntil: 0 };
  if (ok) { b.fails = 0; b.openUntil = 0; } else if (++b.fails >= 5) { b.openUntil = Date.now() + 60_000; b.fails = 0; }
  breakers.set(name, b);
}

/** fetch with timeout + bounded retries with exponential backoff, for fixed provider hosts only. */
export async function providerFetch(provider: string, url: string, init: RequestInit = {}, opts: { timeoutMs?: number; retries?: number } = {}): Promise<Response> {
  if (breakerOpen(provider)) throw new Error(`${provider} temporarily unavailable (circuit open)`);
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(opts.timeoutMs ?? 8000), cache: "no-store" });
      if (res.status >= 500 || res.status === 429) throw new Error(`${provider} HTTP ${res.status}`);
      void countApi(provider, false);
      breakerReport(provider, true);
      return res;
    } catch (e) {
      lastErr = e;
      void countApi(provider, true);
      if (attempt < retries) await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
  breakerReport(provider, false);
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  void logError("provider", `${provider}: ${msg.replace(/key=[^&\s]+/gi, "key=[redacted]")}`);
  throw new Error(`${provider} request failed`, { cause: lastErr });
}
