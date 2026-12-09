import type { NextRequest } from "next/server";
import { sharedCard } from "@/lib/cards/server";
import { cardImage } from "@/lib/cards/render";
import { PRIVATE_IMAGE_CACHE } from "@/lib/cards/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PNG for an owner-created share link. Never cached, so a revoked link stops serving its image immediately. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const c = await sharedCard(token).catch(() => null);
  if (!c) return new Response("Not found", { status: 404, headers: { "Cache-Control": PRIVATE_IMAGE_CACHE, "X-Robots-Tag": "noindex" } });
  return cardImage(c.data, PRIVATE_IMAGE_CACHE);
}
