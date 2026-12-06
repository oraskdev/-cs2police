import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { listNotifications, markNotificationsRead } from "@/lib/account";

export const GET = route(async () => {
  const { user } = await requireUser();
  const notifications = await listNotifications(user.id);
  return json({ notifications, unread: notifications.filter((n) => !n.read).length });
});

const S = z.union([z.object({ all: z.literal(true) }).strict(), z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(100) }).strict()]);

/** Marks the user's own notifications as read. Ids that belong to someone else simply match nothing. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  const updated = await markNotificationsRead(user.id, "all" in b ? "all" : b.ids);
  return json({ ok: true, updated });
});
