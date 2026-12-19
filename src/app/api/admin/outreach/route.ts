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
  fresh,
  previousBetting,
  type Lead,
} from "@/lib/outreach/model";
import { sendOutreachEmail } from "@/lib/email";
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
  z.object({ action: z.literal("send"), rows: batch, replyTo: z.string().trim().max(254).pipe(z.email("Enter a valid email address for replies.")) }),
]);
const SEND_GAP_MS = 700; // stays under the provider's two-requests-a-second limit
const followUpDate = () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);

/**
 * Sends each unsent draft once. A row is first claimed (stage Contacted, revision bumped) so a double click or a
 * second admin cannot send it twice; if the provider then refuses the message the row goes back to Draft with a note.
 */
async function sendDrafts(rows: Lead[], replyTo: string) {
  const results: { domain: string; status: string; detail?: string; lead?: Lead }[] = [];
  for (const [i, l] of rows.entries()) {
    const domain = identity(l);
    const { revision, ...data } = l;
    const claimed = { ...data, stage: "Contacted" as const, followUp: followUpDate() };
    const ok = revision
      ? (await db.outreachLead.updateMany({ where: { domain, revision }, data: { data: claimed, revision: { increment: 1 } } })).count === 1
      : (await db.outreachLead.createMany({ data: [{ domain, data: claimed }], skipDuplicates: true })).count === 1;
    if (!ok) { results.push({ domain, status: "SKIPPED", detail: "changed elsewhere" }); continue; }
    if (i) await new Promise((r) => setTimeout(r, SEND_GAP_MS));
    const sent = await sendOutreachEmail(l.email, l.subject, l.message, replyTo);
    const next = revision ? revision + 1 : 1;
    if (sent.status === "SENT") { results.push({ domain, status: "SENT", lead: { ...claimed, revision: next } }); continue; }
    const back = { ...data, stage: "Draft" as const, notes: (l.notes + `\nSend failed ${new Date().toISOString().slice(0, 10)}: ${sent.detail ?? sent.status}`).trim().slice(0, 2500) };
    await db.outreachLead.updateMany({ where: { domain, revision: next }, data: { data: back, revision: { increment: 1 } } });
    results.push({ domain, status: sent.status, detail: sent.detail, lead: { ...back, revision: next + 1 } });
  }
  return results;
}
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
        if (b.action === "send") {
          const stored = saved.get(domain);
          if (!l.email || !fresh(l) || (stored && !fresh(stored)) || previousBetting(l))
            throw new HttpError(400, `${l.name} is not an unsent draft with an email address.`);
        }
        if (b.action === "check" || b.action === "send") continue;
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
      if (b.action !== "check" && b.action !== "send")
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
  if (b.action === "send") {
    const results = await sendDrafts(rows, b.replyTo);
    await audit({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "outreach.send",
      subjectType: "OutreachLead",
      after: { replyTo: b.replyTo, sent: results.filter((r) => r.status === "SENT").map((r) => r.domain), failed: results.filter((r) => r.status !== "SENT").map((r) => `${r.domain}: ${r.detail ?? r.status}`) },
    });
    return json({ ok: true, results });
  }
  return json({ ok: true });
});
export const maxDuration = 300;
