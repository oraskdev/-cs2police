import { z } from "zod";
import { db } from "../db";
import { HttpError } from "../session";

/** Favorite (followed) pro teams and tournaments. Everything is scoped by the owner's user id. */

export const FOLLOW_KINDS = ["team", "tournament"] as const;
export type FollowKind = (typeof FOLLOW_KINDS)[number];
export const MAX_FOLLOWS_PER_KIND = 100;

export const FOLLOW_INPUT = z.object({ kind: z.enum(FOLLOW_KINDS), id: z.number().int().positive().max(2_147_483_647), follow: z.boolean() }).strict();

export type FollowList = {
  teams: { id: number; name: string; slug: string; acronym: string | null }[];
  tournaments: { id: number; name: string; slug: string; leagueName: string | null; beginAt: string | null; endAt: string | null }[];
};

export async function followedIds(userId: string): Promise<{ teams: number[]; tournaments: number[] }> {
  const rows = await db.esportsFollow.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { kind: true, refId: true } });
  return { teams: rows.filter((r) => r.kind === "team").map((r) => r.refId), tournaments: rows.filter((r) => r.kind === "tournament").map((r) => r.refId) };
}

export async function listFollows(userId: string): Promise<FollowList> {
  const ids = await followedIds(userId);
  const [teams, tournaments] = await Promise.all([
    ids.teams.length ? db.esportsTeam.findMany({ where: { id: { in: ids.teams } }, select: { id: true, name: true, slug: true, acronym: true }, orderBy: { name: "asc" } }) : [],
    ids.tournaments.length ? db.esportsTournament.findMany({ where: { id: { in: ids.tournaments } }, select: { id: true, name: true, slug: true, leagueName: true, beginAt: true, endAt: true }, orderBy: { beginAt: "asc" } }) : [],
  ]);
  return { teams, tournaments: tournaments.map((t) => ({ ...t, beginAt: t.beginAt?.toISOString() ?? null, endAt: t.endAt?.toISOString() ?? null })) };
}

/** Follows or unfollows. Only teams/tournaments we already store from PandaScore can be followed. Idempotent. */
export async function setFollow(userId: string, kind: FollowKind, refId: number, follow: boolean): Promise<boolean> {
  if (!follow) {
    await db.esportsFollow.deleteMany({ where: { userId, kind, refId } });
    return false;
  }
  const exists = kind === "team"
    ? await db.esportsTeam.findUnique({ where: { id: refId }, select: { id: true } })
    : await db.esportsTournament.findUnique({ where: { id: refId }, select: { id: true } });
  if (!exists) throw new HttpError(404, kind === "team" ? "Team not found." : "Tournament not found.", "not_found");
  const n = await db.esportsFollow.count({ where: { userId, kind } });
  const already = await db.esportsFollow.findUnique({ where: { userId_kind_refId: { userId, kind, refId } }, select: { id: true } });
  if (already) return true;
  if (n >= MAX_FOLLOWS_PER_KIND) throw new HttpError(409, `You can follow up to ${MAX_FOLLOWS_PER_KIND} ${kind === "team" ? "teams" : "tournaments"}.`, "follow_limit");
  await db.esportsFollow.createMany({ data: [{ userId, kind, refId }], skipDuplicates: true });
  return true;
}
