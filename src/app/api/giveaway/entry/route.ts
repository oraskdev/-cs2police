import { body, json, route } from "@/lib/http";
import { clientIp, getAuth, requireUser } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import { ENTRY_SCHEMA, ENTRY_UPDATE_SCHEMA, enterGiveaway, ineligibleReason, ownEntry, updateEntry, viewOwnEntry, withdrawEntry } from "@/lib/giveaway";

/** The signed-in visitor's own entry (their own contact details only). Anonymous visitors get `signedIn: false`. */
export const GET = route(async () => {
  const a = await getAuth();
  if (!a) return json({ signedIn: false, entry: null, ineligible: null });
  const own = await ownEntry(a.user);
  return json({ signedIn: true, name: a.user.personaName, entry: own?.entry ? viewOwnEntry(own.entry) : null, ineligible: ineligibleReason(a.user)?.message ?? null });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, ENTRY_SCHEMA);
  const r = await enterGiveaway(user, b, ipHash(await clientIp()));
  return json({ entry: viewOwnEntry(r.entry), created: r.created }, r.created ? 201 : 200);
});

export const PATCH = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, ENTRY_UPDATE_SCHEMA);
  return json({ entry: viewOwnEntry(await updateEntry(user, b)) });
});

export const DELETE = route(async () => {
  const { user } = await requireUser();
  await withdrawEntry(user);
  return json({ ok: true });
});
