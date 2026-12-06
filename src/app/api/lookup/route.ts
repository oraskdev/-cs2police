import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { getSetting } from "@/lib/settings";
import { lookup } from "@/lib/lookup";

const S = z.object({ input: z.string().min(1).max(200), bareVanity: z.boolean().optional() });

export const POST = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const perMin = await getSetting("limit.lookups_per_minute");
  const rl = await rateLimit(`lookup:${ipHash(ip)}`, perMin, 60);
  if (!rl.ok) return fail(429, "Too many lookups. Please wait a minute and try again.", "rate_limited");
  const b = await body(req, S);
  const r = await lookup(b.input, { allowBareVanity: b.bareVanity, insights: true });
  if (!r.ok) return fail(r.status, r.error);
  return json(r);
});
