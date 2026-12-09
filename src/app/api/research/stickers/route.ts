import { readFile } from "node:fs/promises";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import path from "node:path";

/**
 * Vendored ByMykel/CSGO-API sticker snapshot (stored gzip-compressed in the repo). Served from its own route so the
 * ~2.6 MB catalogue never enters the shared client bundle; the response is compressed again on the way out by the
 * server's normal HTTP compression. The client requests it with a ?v=<commit> suffix, so a day of caching is safe.
 */
let cached: Promise<Buffer> | null = null;
const load = () => (cached ??= readFile(path.join(process.cwd(), "src/tools/research/data/stickers.json.gz")).then((gz) => promisify(gunzip)(gz)));

export async function GET() {
  let body: Buffer;
  try { body = await load(); } catch {
    cached = null;
    return Response.json({ error: "Sticker dataset missing on this deployment." }, { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800", "X-Robots-Tag": "noindex" } });
}
