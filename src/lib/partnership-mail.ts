import { Webhook } from "standardwebhooks";
import { convert } from "html-to-text";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { publicId } from "./crypto";
import { providerFetch } from "./usage";
import { PARTNERSHIP_EMAIL, PARTNERSHIP_ALIAS } from "./partnership-address";

const addresses = [PARTNERSHIP_EMAIL, PARTNERSHIP_ALIAS];
const recipients = z.object({
  to: z.array(z.string()), cc: z.array(z.string()).nullish(), bcc: z.array(z.string()).nullish(),
});
const receivedEvent = recipients.extend({ email_id: z.uuid() });
const receivedMail = recipients.extend({
  id: z.uuid(), from: z.string(), subject: z.string().nullish(), text: z.string().nullish(), html: z.string().nullish(),
  reply_to: z.array(z.string()).nullish(), attachments: z.array(z.object({ filename: z.string().nullish() })).nullish(),
});

function mailbox(value: string) {
  const address = (/<([^<>]+)>\s*$/.exec(value)?.[1] ?? value).trim();
  return z.email().safeParse(address).success ? address : null;
}

function isPartnershipMail(r: z.infer<typeof recipients>) {
  return [...r.to, ...(r.cc ?? []), ...(r.bcc ?? [])].some((s) => addresses.includes(mailbox(s)?.toLowerCase() ?? ""));
}

export function verifyEmailEvent(raw: string, headers: Headers, secret: string) {
  return new Webhook(secret).verify(raw, {
    "webhook-id": headers.get("svix-id") ?? "",
    "webhook-timestamp": headers.get("svix-timestamp") ?? "",
    "webhook-signature": headers.get("svix-signature") ?? "",
  });
}

export async function importPartnershipEmail(event: unknown, apiKey: string | undefined) {
  const envelope = z.object({ type: z.string(), data: z.unknown() }).parse(event);
  if (envelope.type !== "email.received") return;
  const data = receivedEvent.parse(envelope.data);
  if (!isPartnershipMail(data)) return;
  const where = { receivedEmailId: data.email_id };
  const select = { publicId: true } as const;
  const existing = await db.ticket.findUnique({ where, select });
  if (existing) return existing.publicId;
  if (!apiKey) throw new Error("Receiving API key is missing");
  const res = await providerFetch("resend-receiving", `https://api.resend.com/emails/receiving/${data.email_id}?html_format=cid`, {
    headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store",
  }, { retries: 0 });
  if (!res.ok) throw new Error(`Email retrieval returned HTTP ${res.status}`);
  const mail = receivedMail.parse(await res.json());
  if (mail.id !== data.email_id || !isPartnershipMail(mail)) throw new Error("Received email does not match event");
  const text = mail.text?.trim() || (mail.html && convert(mail.html, { wordwrap: false, selectors: [{ selector: "img", format: "skip" }] }).trim()) || "(No message text)";
  const files = mail.attachments?.map((a) => a.filename || "Unnamed attachment") ?? [];
  const body = [
    `From: ${mail.from}`,
    text.length > 100_000 ? text.slice(0, 100_000) + "\n[Long message. Full original available in Resend.]" : text,
    files.length ? `Attachments held in Resend: ${files.join(", ")}` : "",
  ].filter(Boolean).join("\n\n").replaceAll("\u0000", "");
  try {
    const ticket = await db.ticket.create({ select, data: {
      receivedEmailId: mail.id, publicId: publicId("T", 8), category: "partnership",
      email: (mail.reply_to ?? []).map(mailbox).find(Boolean) ?? mailbox(mail.from),
      subject: mail.subject?.replaceAll("\u0000", "").trim() || "(No subject)", messages: { create: { body } },
    } });
    return ticket.publicId;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const duplicate = await db.ticket.findUnique({ where, select });
      if (duplicate) return duplicate.publicId;
    }
    throw e;
  }
}
