import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { body, fail, json, route } from "@/lib/http";
import { ipHash } from "@/lib/crypto";
import { rateLimit } from "@/lib/ratelimit";
import { flag } from "@/lib/settings";
import { validInspect } from "@/tools/inventory/shared";

const schema = z.object({ inspect: z.string().max(8192).refine(validInspect) });
const jobs = new Map<string, { id: string; next: number; expires: number }>();
const pending = (seconds: number) => json({ status: "pending" }, 202, { "Retry-After": String(seconds) });

export const POST = route(async req => {
  if (!(await flag("flag.inventory_lookup"))) return fail(404, "Not found");
  const { inspect } = await body(req, schema);
  const apiKey = env.steamWebApiComKey;
  if (!apiKey) return fail(503, "Image rendering is unavailable. Open Inspect in CS2 to view this copy.");
  const key = createHash("sha256").update("inventory-front-960:" + inspect).digest("hex");
  const job = jobs.get(key);
  const now = Date.now();
  if (job && job.next > now) return pending(Math.ceil((job.next - now) / 1000));
  const visitor = ipHash((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim());
  if (!(await rateLimit("inventory-render:" + visitor, 15, 60)).ok ||
      !(await rateLimit("inventory-render:provider", 60, 60)).ok) return fail(429, "Image rendering is busy. Please try again in a minute.");
  const query = job && job.expires > now ? new URLSearchParams({ job_id: job.id, format: "screen" }) :
    new URLSearchParams({ url: inspect, width: "960", format: "screen" });
  let upstream: Response;
  try {
    upstream = await fetch("https://www.steamwebapi.com/steam/api/screenshot?" + query, {
      headers: { "X-Api-Key": apiKey, "Idempotency-Key": key }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(100_000),
    });
  } catch { return fail(503, "The image service did not respond. You can still inspect the item in CS2."); }
  if (upstream.status === 202) {
    const data = await upstream.json().catch(() => null);
    if (!data || typeof data.job_id !== "string" || !/^[\w-]{1,128}$/.test(data.job_id)) return fail(502, "The image service could not start this render.");
    const seconds = Math.max(2, Number(upstream.headers.get("retry-after")) || 10);
    if (jobs.size >= 1000) jobs.delete(jobs.keys().next().value!);
    jobs.set(key, { id: data.job_id, next: Date.now() + seconds * 1000, expires: Date.now() + 3 * 3600_000 });
    return pending(seconds);
  }
  if (upstream.status === 404 || upstream.status === 410) jobs.delete(key);
  if (!upstream.ok || upstream.headers.get("content-type")?.split(";")[0] !== "image/avif") {
    return fail(503, "The image service cannot render this copy right now. Use Inspect in CS2 to view it in game.");
  }
  return new Response(upstream.body, { headers: { "Content-Type": "image/avif", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});
