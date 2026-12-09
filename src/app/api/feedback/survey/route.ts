import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { clientIp, getAuth } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import { submitSurvey } from "@/lib/feedback";
import { SURVEY_CONTEXTS } from "@/lib/feedback-shared";

/** Optional 1–5 "how useful was this?" answer. Anonymous answers are allowed; only aggregates are shown, to staff. */
export const POST = route(async (req) => {
  const b = await body(req, z.object({ context: z.enum(SURVEY_CONTEXTS), score: z.number().int().min(1).max(5) }).strict());
  const a = await getAuth();
  const limitKey = a ? a.user.id : `ip:${ipHash(await clientIp())}`;
  await submitSurvey({ userId: a?.user.id ?? null, limitKey, context: b.context, score: b.score });
  return json({ ok: true }, 201);
});
