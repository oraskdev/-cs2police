import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { clientIp, getAuth, HttpError, requireUser } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import { countUse, rate, report, setFavorite, unpublish } from "@/lib/config-library/server";
import { REPORT_REASONS } from "@/lib/config-library/shared";

const ACTION = z.discriminatedUnion("action", [
  z.object({ action: z.literal("unpublish") }).strict(),
  z.object({ action: z.literal("rate"), stars: z.number().int().min(1).max(5).nullable() }).strict(),
  z.object({ action: z.literal("favorite"), on: z.boolean() }).strict(),
  z.object({ action: z.literal("copy") }).strict(),
  z.object({ action: z.literal("report"), reason: z.enum(REPORT_REASONS), message: z.string().max(2000).optional() }).strict(),
]);

export const POST = route<{ slug: string }>(async (req, { slug }) => {
  const a = await body(req, ACTION);
  if (a.action === "copy") {
    const auth = await getAuth();
    const counted = await countUse(slug, "copy", auth ? `u:${auth.user.id}` : `ip:${ipHash(await clientIp())}`);
    return json({ ok: true, counted });
  }
  const { user } = await requireUser();
  if (user.state && user.state !== "ACTIVE" && a.action !== "unpublish") throw new HttpError(403, "This account cannot rate, favourite or report right now.", "restricted");
  if (a.action === "unpublish") return json(await unpublish(user.id, slug));
  if (a.action === "rate") return json({ rating: await rate(user.id, slug, a.stars) });
  if (a.action === "favorite") return json(await setFavorite(user.id, slug, a.on));
  return json(await report(user.id, slug, a.reason, a.message ?? ""), 201);
});
