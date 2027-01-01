import { selectedDraw } from "../selected";
import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { claimPrize, viewOwnEntry } from "@/lib/giveaway";

export const POST = route(async req => {
  const { user } = await requireUser();
  const { tradeUrl, entryId } = await body(req, z.object({ entryId: z.string().min(1).max(100).optional(), tradeUrl: z.string().trim().min(1).max(200) }).strict());
  return json({ entry: viewOwnEntry(await claimPrize(user, tradeUrl, entryId, entryId ? undefined : selectedDraw(req))) });
});
