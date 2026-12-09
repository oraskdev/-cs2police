import type { NextRequest } from "next/server";
import { fail, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { buildCard } from "@/lib/cards/server";
import { cardImage } from "@/lib/cards/render";
import { PRIVATE_IMAGE_CACHE, isCardKind } from "@/lib/cards/types";

export const runtime = "nodejs";

/** Owner-only preview (and direct PNG download) of a card before any share link exists. Never cached. */
export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser();
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind");
  if (!isCardKind(kind)) return fail(400, "Unknown card type.", "validation");
  const data = await buildCard(user.id, kind, sp.get("ref")?.slice(0, 80) || null, { showName: sp.get("showName") === "1", showSteamId: sp.get("showSteamId") === "1" });
  const res = cardImage(data, PRIVATE_IMAGE_CACHE);
  if (sp.get("download") === "1") res.headers.set("Content-Disposition", `attachment; filename="cs2police-${kind.replace(/_/g, "-")}.png"`);
  return res;
});
