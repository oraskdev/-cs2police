import type { NextRequest } from "next/server";
import { crosshairCodeCard } from "@/lib/cards/server";
import { cardImage } from "@/lib/cards/render";
import { PUBLIC_IMAGE_CACHE } from "@/lib/cards/types";

export const runtime = "nodejs";

/** Public crosshair card from a share code: /og/crosshair?code=CS… The code is public data, nothing is stored. */
export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") ?? "").trim().slice(0, 80);
  const card = code ? crosshairCodeCard(code) : null;
  if (!card) return new Response("Not a valid crosshair share code", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  return cardImage(card, PUBLIC_IMAGE_CACHE);
}
