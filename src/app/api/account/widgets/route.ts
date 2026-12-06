import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { WidgetCreateInput, createWidget, listWidgets } from "@/lib/widgets";

/** The signed-in account's own widgets with 30-day load counts. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ widgets: await listWidgets(user.id) });
});

/** Create a widget (same-origin, signed-in, active accounts only; 20 per account). */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const w = await createWidget(user, await body(req, WidgetCreateInput));
  return json({ publicId: w.publicId }, 201);
});
