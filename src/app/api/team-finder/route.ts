import { json, route } from "@/lib/http";
import { getAuth, HttpError, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { deleteListing, SEARCH_SCHEMA, searchListings, upsertListing } from "@/lib/community/finder";

/** GET /api/team-finder?region=&language=&map=&role=&goal=&skillKind=&lookingFor=&day=&q= → listings visible to the viewer. */
export const GET = route(async (req) => {
  const a = await getAuth();
  const p = SEARCH_SCHEMA.safeParse(Object.fromEntries([...req.nextUrl.searchParams].filter(([, v]) => v !== "")));
  if (!p.success) throw new HttpError(400, "Invalid filter.", "validation");
  return json({ listings: await searchListings(a?.user.id ?? null, p.data) });
});

/** PUT: create or update the signed-in user's own listing. */
export const PUT = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`tf-listing:${user.id}`, 30, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many changes. Try again later.", "rate_limited");
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json({ listing: await upsertListing(user.id, raw) });
});

/** DELETE: removes the listing immediately. */
export const DELETE = route(async () => {
  const { user } = await requireUser();
  await deleteListing(user.id);
  return json({ ok: true });
});
