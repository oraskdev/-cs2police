import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { configCard } from "@/lib/cards/server";
import { cardImage } from "@/lib/cards/render";
import { PUBLIC_IMAGE_CACHE } from "@/lib/cards/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public card for an approved community library config (also its social preview image). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const r = /^[a-z0-9-]{3,80}$/.test(slug)
    ? await db.libraryConfig.findUnique({ where: { slug }, include: { user: { select: { personaName: true, state: true } } } }).catch(() => null)
    : null;
  if (!r || r.status !== "approved") return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  const creator = r.anonymous || r.user.state === "DELETED" ? null : r.user.personaName;
  return cardImage({ ...configCard(r.title, r.text, creator, r.type), source: "Community config library · reviewed for official-server use" }, PUBLIC_IMAGE_CACHE);
}
