import { rewardViewer } from "@/lib/reward-connection";
import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { enrollReward, requestSkin, rewardStatus, HOUR } from "@/lib/name-rewards";

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const input = await body(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("enroll"), accept: z.literal(true) }),
    z.object({ action: z.literal("redeem"), cycle: z.number().int().positive().default(1), tradeUrl: z.string().trim().max(300) }),
  ]));
  if (input.action === "enroll") await enrollReward(user);
  else await requestSkin(user, input.tradeUrl, input.cycle);
  return json({ ok: true });
});

/** Read-only summary for the Chrome popup. The session determines whose balance is returned. */
export const GET = route(async (req) => {
  const auth = req.headers.get("authorization");
  const user = auth ? await rewardViewer(auth) : (await requireUser()).user;
  const { place, open } = await rewardStatus(user.id);
  const hours = place ? Math.floor(place.progressMs / HOUR) : 0;
  const latest = place?.claims[0];
  return json({ name: user.personaName, open, reward: place && {
    hours, pendingCents: hours, availableCents: place._count.claims * 168,
    checkedAt: place.checkedAt, observation: place.observation,
    state: place._count.claims ? "earned" : latest?.requestedAt && !latest.deliveredAt ? "requested" : "earning",
    completedCycles: place.completedCycles, skin: latest?.skin ?? null, steamPriceCents: latest?.steamPriceCents ?? null, priceDate: latest?.priceDate ?? null,
  } });
});
