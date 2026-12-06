import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { EVIDENCE_SCHEMA, getEnhancedCase, readEvidenceItems, saveEvidenceItems } from "@/lib/enhanced";

/** Evidence organiser. Owner + Enhanced Report only; entries are stored encrypted. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  const c = await getEnhancedCase(user, id);
  return json({ items: readEvidenceItems(c), evidenceExpiresAt: c.evidenceExpiresAt?.toISOString() ?? null });
});

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const b = await body(req, EVIDENCE_SCHEMA);
  return json(await saveEvidenceItems(user, id, b.items));
});
