import { selectedDraw } from "../selected";
import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { recheckBonus, viewOwnEntry } from "@/lib/giveaway";

/** "Re-check my name": reads the live Steam display name and updates the bonus tickets. Rate limited. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  return json({ entry: viewOwnEntry(await recheckBonus(user, selectedDraw(req))) });
});
