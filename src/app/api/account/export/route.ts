import { route } from "@/lib/http";
import { HttpError, requireMember } from "@/lib/session";
import { exportUserData } from "@/lib/account";
import { rateLimit } from "@/lib/ratelimit";

/** Self-service data export: a JSON download of everything linked to the signed-in account. */
export const GET = route(async () => {
  const { user } = await requireMember();
  const rl = await rateLimit(`export:${user.id}`, 10, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many exports. Try again in an hour.", "rate_limited");
  const data = await exportUserData(user.id);
  const name = `cs2police-data-export-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" },
  });
});
