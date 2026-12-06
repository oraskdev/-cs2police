import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { deleteSavedConfig } from "@/lib/account";

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteSavedConfig(user.id, id); // 404 unless the row belongs to this user
  return json({ ok: true });
});
