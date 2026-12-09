import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { joinWithToken, previewInvite } from "@/lib/community/teams";

/** GET ?token=: team name and status of an invite link (signed-in users only). */
export const GET = route(async (req) => {
  await requireUser();
  return json(await previewInvite(req.nextUrl.searchParams.get("token") ?? ""));
});

const S = z.object({ token: z.string().min(10).max(100) }).strict();

/** POST { token }: joins the team as a member. Expired links answer 410. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json(await joinWithToken(user.id, b.token));
});
