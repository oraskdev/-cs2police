import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import {
  ALERT_SCHEMA, HOLDING_SCHEMA, LIST_SCHEMA, addAlert, addHolding, addListItem, deleteAlert, deleteHolding, deleteListItem,
  disableAlertEmails, portfolioView, updateAlert, updateHolding, updateListTarget,
} from "@/lib/skins/portfolio";

/**
 * Private skin lists, portfolio and price alerts of the signed-in user.
 * GET → everything; POST {type, data} creates; PATCH {type, id, data} updates; DELETE ?type=&id= removes.
 * Every operation is scoped to the signed-in user: another user's id answers 404.
 */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json(await portfolioView(user.id));
});

const id = z.string().min(1).max(40);
const POST_SCHEMA = z.discriminatedUnion("type", [
  z.object({ type: z.literal("list"), data: LIST_SCHEMA }).strict(),
  z.object({ type: z.literal("holding"), data: HOLDING_SCHEMA }).strict(),
  z.object({ type: z.literal("alert"), data: ALERT_SCHEMA }).strict(),
  z.object({ type: z.literal("alert-emails-off") }).strict(),
]);
const PATCH_SCHEMA = z.discriminatedUnion("type", [
  z.object({ type: z.literal("list"), id, data: z.object({ targetUsdCents: z.number().int().min(1).max(100_000_000).nullable() }).strict() }).strict(),
  z.object({ type: z.literal("holding"), id, data: HOLDING_SCHEMA }).strict(),
  z.object({ type: z.literal("alert"), id, data: z.object({ active: z.boolean().optional(), email: z.boolean().optional() }).strict() }).strict(),
]);

async function limit(userId: string) {
  const rl = await rateLimit(`skins-portfolio:${userId}`, 120, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Try again later.", "rate_limited");
}

export const POST = route(async (req) => {
  const { user } = await requireUser();
  await limit(user.id);
  const b = await body(req, POST_SCHEMA);
  if (b.type === "list") await addListItem(user.id, b.data);
  else if (b.type === "holding") await addHolding(user.id, b.data);
  else if (b.type === "alert") await addAlert(user.id, b.data);
  else await disableAlertEmails(user.id);
  return json(await portfolioView(user.id), 201);
});

export const PATCH = route(async (req) => {
  const { user } = await requireUser();
  await limit(user.id);
  const b = await body(req, PATCH_SCHEMA);
  if (b.type === "list") await updateListTarget(user.id, b.id, b.data.targetUsdCents);
  else if (b.type === "holding") await updateHolding(user.id, b.id, b.data);
  else await updateAlert(user.id, b.id, b.data);
  return json(await portfolioView(user.id));
});

export const DELETE = route(async (req) => {
  const { user } = await requireUser();
  const type = z.enum(["list", "holding", "alert"]).safeParse(req.nextUrl.searchParams.get("type"));
  const i = id.safeParse(req.nextUrl.searchParams.get("id"));
  if (!type.success || !i.success) throw new HttpError(400, "type and id are required", "validation");
  if (type.data === "list") await deleteListItem(user.id, i.data);
  else if (type.data === "holding") await deleteHolding(user.id, i.data);
  else await deleteAlert(user.id, i.data);
  return json(await portfolioView(user.id));
});
