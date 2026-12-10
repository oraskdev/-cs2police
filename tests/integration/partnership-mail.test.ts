import { randomUUID } from "node:crypto";
import { Webhook } from "standardwebhooks";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { importPartnershipEmail, verifyEmailEvent } from "@/lib/partnership-mail";
import { providerFetch } from "@/lib/usage";
import { PARTNERSHIP_EMAIL, PARTNERSHIP_ALIAS } from "@/lib/partnership-address";

vi.mock("@/lib/usage", () => ({ providerFetch: vi.fn() }));
const ids: string[] = [];
afterAll(() => db.ticket.deleteMany({ where: { receivedEmailId: { in: ids } } }));

describe("partnership mailbox", () => {
  it("checks the signature over the original bytes and rejects stale deliveries", () => {
    const secret = "whsec_" + Buffer.from("integration test only").toString("base64");
    const raw = '{"type":"email.received"}';
    const sign = (now: Date) => new Headers({ "svix-id": "test-event", "svix-timestamp": String(Math.floor(+now / 1000)),
      "svix-signature": new Webhook(secret).sign("test-event", now, raw) });
    const headers = sign(new Date());
    expect(verifyEmailEvent(raw, headers, secret)).toEqual({ type: "email.received" });
    expect(() => verifyEmailEvent(raw + " ", headers, secret)).toThrow();
    expect(() => verifyEmailEvent(raw, sign(new Date(Date.now() - 600000)), secret)).toThrow();
  });

  it.each([PARTNERSHIP_EMAIL, PARTNERSHIP_ALIAS])("delivers %s once, including concurrent redeliveries", async (recipient) => {
    const id = randomUUID(); ids.push(id);
    const to = [recipient.toUpperCase()];
    const event = { type: "email.received", data: { email_id: id, to } };
    vi.mocked(providerFetch).mockImplementation(async () => Response.json({
      id, to, from: "Partner <sender@example.org>", reply_to: ["reply@example.org"], subject: "Partnership",
      text: null, html: "<p>Hello <b>CS2Police</b></p>", attachments: [{ filename: "brief.pdf" }],
    }));
    const receipts = await Promise.all([importPartnershipEmail(event, "test"), importPartnershipEmail(event, "test")]);
    const ticket = await db.ticket.findUniqueOrThrow({ where: { receivedEmailId: id }, include: { messages: true } });
    expect(ticket).toMatchObject({ category: "partnership", email: "reply@example.org", status: "OPEN", userId: null });
    expect(receipts).toEqual([ticket.publicId, ticket.publicId]);
    expect(ticket.messages).toHaveLength(1);
    expect(ticket.messages[0].body).toContain("Hello CS2Police");
    expect(ticket.messages[0].body).toContain("brief.pdf");
  });

  it("ignores mail for other addresses without retrieving its contents", async () => {
    vi.mocked(providerFetch).mockClear();
    await importPartnershipEmail({ type: "email.received", data: { email_id: randomUUID(), to: ["someone@example.org"] } }, "test");
    expect(providerFetch).not.toHaveBeenCalled();
  });
});
