import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { WidgetUpdateInput, deleteWidget, updateWidget } from "@/lib/widgets";

/** Rename a widget or change its stated domain. Someone else's widget id answers 404. */
export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const w = await updateWidget(user.id, id, await body(req, WidgetUpdateInput));
  return json({ publicId: w.publicId, name: w.name, siteDomain: w.siteDomain });
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteWidget(user.id, id);
  return json({ ok: true });
});
