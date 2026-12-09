import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { createMatchRecordFromDemo, MATCH_MODES_FROM_DEMO } from "@/lib/demo/service";

const S = z.object({ mode: z.enum(MATCH_MODES_FROM_DEMO).default("premier") });

/** Create an After Match Review record from your own line in a finished analysis. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json(await createMatchRecordFromDemo(user.id, id, b.mode), 201);
});
