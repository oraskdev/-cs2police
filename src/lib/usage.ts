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
const retryAfterUntil = new Map<string, number>();
export function resetProviderBreaker(provider: string) {
  breakers.delete(provider);
  retryAfterUntil.delete(provider);
}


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

/** Strips credentials from provider error text and URLs: key/token query params, bot tokens in paths, auth headers. */
export function redactProviderText(text: string): string {
  return text
    .replace(/\b((?:api[_-]?)?key|token|access_token|secret|assertion|sig(?:nature)?)=[^&\s"']+/gi, "$1=[redacted]")
    .replace(/\/bot[0-9]+:[A-Za-z0-9_-]+/g, "/bot[redacted]")
    .replace(/\b(Bearer|Bot|Basic)\s+[A-Za-z0-9._~+/=:-]{8,}/g, "$1 [redacted]");
}

const lastOkWrite = new Map<string, number>();
/**
 * Records the last observed outcome per provider for the integrations panel. Successes are written at most every
 * 30 s per provider and process (a failure resets that); failures are always written. Never stores URLs or secrets.
 */
export async function recordProviderOutcome(provider: string, ok: boolean, status: number | null, error?: string) {
  try {
    const now = new Date();
    if (ok) {
      if (Date.now() - (lastOkWrite.get(provider) ?? 0) < 30_000) return;
      lastOkWrite.set(provider, Date.now());
      await db.providerStatus.upsert({ where: { provider }, create: { provider, lastSuccessAt: now, lastStatus: status }, update: { lastSuccessAt: now, lastStatus: status } });
    } else {
      lastOkWrite.delete(provider);
      const lastError = error ? redactProviderText(error).slice(0, 300) : null;
      await db.providerStatus.upsert({ where: { provider }, create: { provider, lastFailureAt: now, lastStatus: status, lastError }, update: { lastFailureAt: now, lastStatus: status, lastError } });
    }
  } catch {}
}

/** 2xx/3xx and 404 (a valid "not found" answer) count as a successful exchange; other 4xx usually mean a key problem. */
export function isProviderSuccess(status: number): boolean {
  return (status >= 200 && status < 400) || status === 404;
}

/** fetch with timeout + bounded retries with exponential backoff, for fixed provider hosts only. */
export async function providerFetch(provider: string, url: string, init: RequestInit = {}, opts: { timeoutMs?: number; retries?: number; respectRetryAfter?: boolean } = {}): Promise<Response> {
  if (opts.respectRetryAfter && (retryAfterUntil.get(provider) ?? 0) > Date.now()) {
    throw new Error(`${provider} temporarily rate limited`, { cause: new Error("HTTP 429") });
  }
  if (breakerOpen(provider)) throw new Error(`${provider} temporarily unavailable (circuit open)`);
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  let lastStatus: number | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(opts.timeoutMs ?? 8000), cache: "no-store" });
      lastStatus = res.status;
      if (res.status === 429 && opts.respectRetryAfter) {
        const header = res.headers.get("retry-after")?.trim() ?? "";
        const now = Date.now();
        const until = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
        retryAfterUntil.set(provider, Math.max(retryAfterUntil.get(provider) ?? 0, Number.isFinite(until) && until > now ? until : now + 60_000));
        void countApi(provider, true);
        void recordProviderOutcome(provider, false, 429, "HTTP 429");
        return res;
      }
      if (res.status >= 500 || res.status === 429) throw new Error(`${provider} HTTP ${res.status}`);
      void countApi(provider, false);
      breakerReport(provider, true);
      const ok = isProviderSuccess(res.status);
      void recordProviderOutcome(provider, ok, res.status, ok ? undefined : `HTTP ${res.status}`);
      return res;
    } catch (e) {
      lastErr = e;
      void countApi(provider, true);
      if (attempt < retries) await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
  breakerReport(provider, false);
  const msg = redactProviderText(lastErr instanceof Error ? lastErr.message : String(lastErr));
  void recordProviderOutcome(provider, false, lastStatus, msg);
  void logError("provider", `${provider}: ${msg}`);
  throw new Error(`${provider} request failed`, { cause: lastErr });
}
