// Fixed Steam Community endpoint for the site's public CS2 inventory reader.
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

const key = Buffer.from(process.env.INVENTORY_RELAY_KEY ?? "");
if (key.length < 32) throw new Error("Inventory reader key required");
let active = 0;
let pauseUntil = 0;
let minuteStart = 0;
let requests = 0;

createServer(async (req, res) => {
  const end = (status, data = "") => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(data);
  };
  if (req.method !== "GET") return end(405);
  if (req.url === "/health") return end(200, '{"ok":true}');
  const token = Buffer.from(String(req.headers["x-relay-key"] ?? ""));
  if (token.length !== key.length || !timingSafeEqual(token, key)) return end(404);
  const local = new URL(req.url, "http://localhost");
  if (!/^\/inventory\/7656119\d{10}\/730\/2$/.test(local.pathname)) return end(400);
  const cursor = local.searchParams.get("start_assetid");
  if (cursor !== null && !/^\d{1,24}$/.test(cursor)) return end(400);
  const now = Date.now();
  if (now - minuteStart >= 60_000) { minuteStart = now; requests = 0; }
  if (now < pauseUntil || active >= 2 || requests >= 12) return end(429);
  active++;
  requests++;
  try {
    const target = new URL(local.pathname, "https://steamcommunity.com");
    target.search = "l=english&count=2000";
    if (cursor) target.searchParams.set("start_assetid", cursor);
    const upstream = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(12_000) });
    if (upstream.status === 429) {
      const header = upstream.headers.get("retry-after");
      const seconds = Number(header);
      const until = Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(header);
      pauseUntil = Math.max(Date.now() + 600_000, Number.isFinite(until) ? until : 0);
    }
    if (!upstream.ok) { await upstream.body?.cancel(); return end(upstream.status); }
    if (!upstream.headers.get("content-type")?.includes("application/json")) return end(502);
    const chunks = [];
    let bytes = 0;
    for await (const chunk of upstream.body) {
      bytes += chunk.length;
      if (bytes > 16 * 1024 * 1024) return end(502);
      chunks.push(chunk);
    }
    end(200, Buffer.concat(chunks));
  } catch { end(502); }
  finally { active--; }
}).listen(Number(process.env.PORT ?? 10000), "0.0.0.0");
