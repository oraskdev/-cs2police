import { z } from "zod";
import { adminRoute, requireReason } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { adminSetWidgetDisabled } from "@/lib/widgets";

/** Disable or re-enable a widget. A disabled widget shows a link to the tool instead of the tool. Reason required, audited. */
export const PATCH = adminRoute<{ id: string }>("tools.manage", async ({ params, req, log }) => {
  const b = await body(req, z.object({ disabled: z.boolean(), reason: z.string().max(500).optional() }));
  const reason = requireReason(b.reason);
  const r = await adminSetWidgetDisabled(params.id, b.disabled, reason);
  await log({ action: b.disabled ? "widget.disable" : "widget.enable", subjectType: "Widget", subjectId: params.id, before: r.before, after: r.after, reason });
  return json({ publicId: r.widget.publicId, disabled: !!r.widget.disabledAt });
});
