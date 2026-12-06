import { route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { buildCaseSummary } from "@/lib/enhanced";
import { rateLimit } from "@/lib/ratelimit";

/** Private case summary download (Markdown). Owner + Enhanced Report only; never cached. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`summary:${user.id}`, 30, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many downloads. Try again later.", "rate_limited");
  const { filename, markdown } = await buildCaseSummary(user, id);
  return new Response(markdown, {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" },
  });
});
