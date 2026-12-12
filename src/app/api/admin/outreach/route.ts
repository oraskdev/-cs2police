import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/session";
import { body, json } from "@/lib/http";
import {
  allowedChange,
  importContact,
  identity,
  initial,
  lead,
} from "@/lib/outreach/model";
import {
  catalogue as directory,
  classifySaved,
} from "@/lib/outreach/catalogue";

const catalogue = new Map(
  directory.map((c) => {
    const l = initial(c);
    return [identity(l), l];
  }),
);
const batch = z.array(lead).min(1).max(250);
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("import"),
    contacts: z.array(importContact).min(1).max(250),
  }),
  z.object({ action: z.literal("save"), rows: batch }),
  z.object({ action: z.literal("check"), rows: batch }),
]);
const conflict = () =>
  new HttpError(
    409,
    "A prospect changed or already exists. Refresh before continuing.",
    "conflict",
  );
export const POST = adminRoute("finance.manage", async ({ req, auth }) => {
  const b = await body(req, schema);
  const rows =
    b.action === "import" ? b.contacts.map((c) => initial(c)) : b.rows;
  const keys = rows.map(identity);
  if (new Set(keys).size !== keys.length) throw conflict();
  await db.$transaction(
    async (tx) => {
      const existing = await tx.outreachLead.findMany();
      const saved = new Map(
        existing.map((r) => [
          r.domain,
          classifySaved(
            lead.parse({ ...(r.data as object), revision: r.revision }),
          ),
        ]),
      );
      const blocked = new Set(
        [...saved.values()]
          .filter((l) => l.stage === "Do not contact" && l.email)
          .map((l) => l.email.toLowerCase()),
      );
      const creates = [];
      for (const l of rows) {
        const domain = identity(l);
        const prev = saved.get(domain) ?? catalogue.get(domain);
        if (
          (b.action === "import" && prev) ||
          (b.action !== "import" && !prev) ||
          l.revision !== (prev?.revision ?? 0)
        )
          throw conflict();
        if (prev?.category !== undefined && prev.category !== l.category)
          throw conflict();
        if (
          prev?.stage === "Do not contact" &&
          (l.email !== prev.email || b.action === "check")
        )
          throw conflict();
        if (blocked.has(l.email.toLowerCase()) && l.stage !== "Do not contact")
          throw new HttpError(400, "This address has opted out.");
        const reason = allowedChange(l, prev);
        if (reason) throw new HttpError(400, reason);
        if (b.action === "check") continue;
        const { revision, ...data } = l;
        if (!revision) creates.push({ domain, data });
        else if (
          !(
            await tx.outreachLead.updateMany({
              where: { domain, revision },
              data: { data, revision: { increment: 1 } },
            })
          ).count
        )
          throw conflict();
      }
      if (
        creates.length &&
        (
          await tx.outreachLead.createMany({
            data: creates,
            skipDuplicates: true,
          })
        ).count !== creates.length
      )
        throw conflict();
      if (b.action !== "check")
        await audit(
          {
            actorId: auth.user.id,
            actorRole: auth.user.role,
            action: "outreach." + b.action,
            subjectType: "OutreachLead",
            subjectId: keys.length === 1 ? keys[0] : undefined,
            after: { domains: keys, stages: rows.map((l) => l.stage) },
          },
          tx,
        );
    },
    { timeout: 20000 },
  );
  return json({ ok: true });
});
