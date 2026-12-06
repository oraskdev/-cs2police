import type { User } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { audit } from "./audit";
import { fetchSummaries } from "./steam/api";
import { flag } from "./settings";
import { HttpError } from "./session";

/** Finds or creates the platform user for a verified SteamID and refreshes public profile fields. */
export async function upsertUserFromSteam(steamId: string, acquisition?: { channel?: string; utmSource?: string; utmMedium?: string; utmCampaign?: string; country?: string }): Promise<User> {
  let persona = `Steam user ${steamId.slice(-5)}`;
  let avatar: string | null = null;
  try {
    const [s] = await fetchSummaries([steamId]);
    if (s) { persona = s.personaName; avatar = s.avatar; }
  } catch {}

  const existing = await db.user.findUnique({ where: { steamId } });
  const isOwner = !!env.ownerSteamId && env.ownerSteamId === steamId;

  if (existing) {
    if (existing.state === "DELETED") throw new HttpError(403, "This account was deleted. Contact support to appeal.", "deleted");
    if (existing.state === "SUSPENDED") throw new HttpError(403, "This account is suspended. You can appeal via the contact page.", "suspended");
    const user = await db.user.update({
      where: { id: existing.id },
      data: { personaName: persona, avatarUrl: avatar ?? existing.avatarUrl, lastLoginAt: new Date(), lastActiveAt: new Date(), ...(isOwner && existing.role !== "OWNER" ? { role: "OWNER" } : {}) },
    });
    if (isOwner && existing.role !== "OWNER") await audit({ actorId: user.id, actorRole: "OWNER", action: "owner.bootstrap", subjectType: "User", subjectId: user.id, before: { role: existing.role }, after: { role: "OWNER" }, reason: "OWNER_STEAM_ID match" });
    return user;
  }

  if (!isOwner && !(await flag("flag.signups"))) throw new HttpError(403, "New sign-ups are temporarily paused.", "signups_paused");
  const user = await db.user.create({
    data: {
      steamId,
      personaName: persona,
      avatarUrl: avatar,
      profileUrl: `https://steamcommunity.com/profiles/${steamId}`,
      role: isOwner ? "OWNER" : "USER",
      lastLoginAt: new Date(),
      lastActiveAt: new Date(),
      acquisitionChannel: acquisition?.channel,
      utmSource: acquisition?.utmSource,
      utmMedium: acquisition?.utmMedium,
      utmCampaign: acquisition?.utmCampaign,
      country: acquisition?.country,
    },
  });
  await audit({ actorId: user.id, actorRole: user.role, action: isOwner ? "owner.bootstrap" : "user.signup", subjectType: "User", subjectId: user.id, after: { role: user.role } });
  return user;
}
