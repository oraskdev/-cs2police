import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { getOwnCase, viewCase } from "@/lib/cases";
import { db } from "@/lib/db";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  return json({ case: viewCase(await getOwnCase(user, id)) });
});

const S = z.object({ action: z.enum(["mark_submitted", "unmark_submitted", "archive", "unarchive"]) });

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const c = await getOwnCase(user, id);
  const { action } = await body(req, S);
  const now = new Date();
  const data =
    action === "mark_submitted" ? { status: "USER_MARKED_SUBMITTED" as const, submittedMarkedAt: now, archivedAt: null }
    : action === "unmark_submitted" ? { status: "PREPARED" as const, submittedMarkedAt: null }
    : action === "archive" ? { status: "ARCHIVED" as const, archivedAt: now }
    : { status: c.submittedMarkedAt ? ("USER_MARKED_SUBMITTED" as const) : ("PREPARED" as const), archivedAt: null };
  const updated = await db.case.update({ where: { id: c.id }, data });
  return json({ case: viewCase(updated) });
});

/** Users can permanently delete their own private cases at any time. */
export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  const c = await getOwnCase(user, id);
  await db.case.delete({ where: { id: c.id } });
  return json({ ok: true });
});
