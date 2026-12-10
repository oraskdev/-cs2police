import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { claimSupporterPerks } from "@/lib/supporter";

export const POST = route(async () => {
  const { user } = await requireUser();
  return json(await claimSupporterPerks(user));
});
