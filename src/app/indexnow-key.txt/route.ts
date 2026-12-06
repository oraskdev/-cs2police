import { env } from "@/lib/env";

/** IndexNow ownership file. The key is public by design; 404 when IndexNow is not configured. */
export const dynamic = "force-dynamic";
export function GET() {
  const key = env.indexNowKey;
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
