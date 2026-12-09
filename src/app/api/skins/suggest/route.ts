import { fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { suggestNames } from "@/lib/skins/portfolio";

/** Market-name autocomplete over the cached price list (public names, no personal data). */
export const GET = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`skins-suggest:${ipHash(ip)}`, 120, 60);
  if (!rl.ok) return fail(429, "Too many requests.", "rate_limited");
  return json({ items: await suggestNames(req.nextUrl.searchParams.get("q") ?? "") });
});
