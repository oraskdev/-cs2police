import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { addFavorite, clearFavorites, listFavorites, mergeFavorites, removeFavorite, reorderFavorites } from "@/lib/favorites";
import { FAVORITE_KINDS, FAVORITES_MAX, REF_RE } from "@/lib/favorites-shared";

const Kind = z.enum(FAVORITE_KINDS);
const Item = z.object({ kind: Kind, ref: z.string().regex(REF_RE) });

/** Signed-in users only; every query is scoped to the session's own user id. */
async function writer() {
  const { user } = await requireUser();
  const rl = await rateLimit(`fav:${user.id}`, 300, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many favorite changes. Try again later.", "rate_limited");
  return user;
}

const list = async (userId: string) => json({ favorites: await listFavorites(userId) });

export const GET = route(async () => {
  const { user } = await requireUser();
  return list(user.id);
});

/** `{ kind, ref }` adds one favorite; `{ items: [...] }` merges favorites kept in the browser (idempotent). */
export const POST = route(async (req) => {
  const user = await writer();
  const b = await body(req, z.union([z.object({ items: z.array(Item).max(FAVORITES_MAX * 2) }).strict(), Item.strict()]));
  if ("items" in b) {
    const merged = await mergeFavorites(user.id, b.items);
    return json({ merged, favorites: await listFavorites(user.id) });
  }
  await addFavorite(user.id, b);
  return list(user.id);
});

/** `{ kind, ref }` removes one favorite; `{ all: true, kind? }` clears all (or one kind). */
export const DELETE = route(async (req) => {
  const user = await writer();
  const b = await body(req, z.union([Item.strict(), z.object({ all: z.literal(true), kind: Kind.optional() }).strict()]));
  if ("all" in b) await clearFavorites(user.id, b.kind);
  else await removeFavorite(user.id, b);
  return list(user.id);
});

/** Reorder one kind: `refs` lists that kind's favorites in their new order. */
export const PUT = route(async (req) => {
  const user = await writer();
  const b = await body(req, z.object({ kind: Kind, refs: z.array(z.string().regex(REF_RE)).max(FAVORITES_MAX) }).strict());
  await reorderFavorites(user.id, b.kind, b.refs);
  return list(user.id);
});
