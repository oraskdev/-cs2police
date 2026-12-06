import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "./env";
import { HttpError } from "./session";
import { logError } from "./usage";

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...headers } });
}

export function fail(status: number, message: string, code?: string) {
  return json({ error: message, code }, status);
}

/**
 * CSRF defence for state-changing requests: the Origin (or Referer) header must match our own origin.
 * Combined with SameSite=Lax session cookies and JSON-only bodies.
 */
export function assertSameOrigin(req: NextRequest | Request) {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const src = origin ?? (referer ? safeOrigin(referer) : null);
  if (!src || src !== env.origin) throw new HttpError(403, "Cross-site request blocked.", "csrf");
}

function safeOrigin(u: string): string | null {
  try { return new URL(u).origin; } catch { return null; }
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  return r.data;
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler: same-origin check for mutations, uniform error mapping, no stack leakage. */
export function route<P = Record<string, string>>(fn: (req: NextRequest, params: P) => Promise<Response>, opts: { csrf?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      if (mutating && opts.csrf !== false) assertSameOrigin(req);
      return await fn(req, await ctx.params);
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message, e.code);
      const msg = e instanceof Error ? e.message : String(e);
      void logError("api", msg, new URL(req.url).pathname);
      console.error(JSON.stringify({ level: "error", at: "api", path: new URL(req.url).pathname, msg }));
      return fail(500, "Something went wrong on our side. Please try again.", "internal");
    }
  };
}

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    let s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
}

export function csvResponse(name: string, csv: string) {
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
