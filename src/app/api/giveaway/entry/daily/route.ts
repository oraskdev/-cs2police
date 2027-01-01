import { selectedDraw } from "../selected";
import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { claimDailyTicket, viewOwnEntry } from "@/lib/giveaway";

export const POST = route(async (req) => {
  const { user } = await requireUser();
  return json({ entry: viewOwnEntry(await claimDailyTicket(user, selectedDraw(req))) });
});
